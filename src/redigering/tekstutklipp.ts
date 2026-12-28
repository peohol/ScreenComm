import { DOMSerializer, Fragment, type Node, type ResolvedPos, Slice } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';
import { listenumre } from '../dokument/nummerering';
import { tilInnhold } from './omforming';
import { type Avsnittsattributter, skjema } from './skjema';

const attributter = (node: Node) => node.attrs as Avsnittsattributter;

/** Linjer i samme avsnitt, uten formatering. */
function somLinjer(tekst: string): Slice {
  const noder = tekst
    .split(/\r\n?|\n/)
    .flatMap((linje, i) => [
      ...(i > 0 ? [skjema.node('linjeskift')] : []),
      ...(linje ? [skjema.text(linje)] : []),
    ]);
  return new Slice(Fragment.from(noder), 0, 0);
}

const erKode = ($sted: ResolvedPos) => $sted.parent.attrs.stil === 'kode';

/** Tilpasser det som limes inn til kode eller listen det havner i. */
function tilpass(slice: Slice, $sted: ResolvedPos): Slice {
  const { content, openStart, openEnd } = slice;
  if (erKode($sted)) {
    if (content.childCount > 0 && content.content.some((n) => n.isBlock && n.isAtom)) return slice;
    return somLinjer(content.textBetween(0, content.size, '\n'));
  }
  const { stil, liste } = attributter($sted.parent);
  if (!liste) {
    // Uten dette beholder et tomt avsnitt sin egen stil, og en innlimt overskrift blir brødtekst.
    const blank = stil === 'brodtekst' && $sted.parent.content.size === 0;
    return blank && content.firstChild?.isTextblock ? new Slice(content, 0, openEnd) : slice;
  }
  const punkter = content.content.map((node) =>
    node.isTextblock && attributter(node).stil === 'brodtekst' && !attributter(node).liste
      ? node.type.create(
          { stil: 'brodtekst', liste } satisfies Avsnittsattributter,
          node.content,
          node.marks,
        )
      : node,
  );
  return new Slice(Fragment.from(punkter), openStart, openEnd);
}

/**
 * Listepunkter er flate avsnitt i dokumentet. Andre programmer trenger ekte lister, nøstet etter
 * nivå, slik Google Dokumenter også skriver dem.
 */
export class Listeserialisator extends DOMSerializer {
  override serializeFragment(
    fragment: Fragment,
    valg?: { document?: Document },
    mal?: HTMLElement | DocumentFragment,
  ) {
    const ut = super.serializeFragment(fragment, valg, mal);
    if (!mal) samleLister(ut, numreI(fragment));
    return ut;
  }
}

/** Numrene punktene har når utsnittet står for seg selv. */
const numreI = (utsnitt: Fragment) =>
  utsnitt.firstChild?.isBlock
    ? listenumre(tilInnhold(skjema.node('doc', null, utsnitt)).blokker)
    : new Map<number, number>();

function samleLister(rot: HTMLElement | DocumentFragment, numre: ReturnType<typeof listenumre>) {
  /** De åpne listene, ytterst først. */
  let apne: HTMLElement[] = [];
  for (const [i, punkt] of [...rot.children].entries()) {
    const { liste, niva = '0' } = (punkt as HTMLElement).dataset;
    if (!liste) {
      apne = [];
      continue;
    }
    const tagg = liste === 'nummer' ? 'OL' : 'UL';
    const dybde = Number(niva) + 1;
    apne.length = Math.min(apne.length, dybde);
    if (apne.length === dybde && apne.at(-1)?.tagName !== tagg) apne.pop();
    while (apne.length < dybde) {
      const ny = punkt.ownerDocument.createElement(tagg);
      const nummer = numre.get(i) ?? 1;
      // Listen fortsetter etter et bilde eller sideskift.
      if (nummer > 1 && apne.length === dybde - 1) ny.setAttribute('start', `${nummer}`);
      const ytre = apne.at(-1);
      if (ytre) ytre.append(ny);
      else punkt.before(ny);
      apne.push(ny);
    }
    const li = punkt.ownerDocument.createElement('li');
    li.append(...punkt.childNodes);
    apne.at(-1)?.append(li);
    punkt.remove();
  }
}

/** Ren tekst med listetegn, så en kopiert liste fortsatt er en liste i en e-post eller prompt. */
function somTekst({ content }: Slice): string {
  if (!content.firstChild?.isBlock || content.childCount === 1) {
    return content.textBetween(0, content.size, '\n\n');
  }
  const numre = numreI(content);
  let ut = '';
  let forrige = false;
  content.forEach((node, _pos, i) => {
    if (!node.isTextblock) return;
    const { liste } = attributter(node);
    const nummer = numre.get(i);
    const merke = nummer === undefined ? '- ' : `${nummer}. `;
    const tekst = node.textBetween(0, node.content.size);
    if (ut) ut += forrige && liste ? '\n' : '\n\n';
    ut += liste ? `${'  '.repeat(liste.niva)}${merke}${tekst}` : tekst;
    forrige = !!liste;
  });
  return ut;
}

export const tekstutklipp = new Plugin({
  props: {
    clipboardTextSerializer: somTekst,
    // Blanke linjer i kode skal være med. Ellers er de bare skille mellom avsnitt.
    clipboardTextParser: (tekst, $sted) =>
      erKode($sted) ? somLinjer(tekst) : (null as unknown as Slice),
    // Celler i en tabellrad blir ett avsnitt, og må ikke gli sammen til ett ord.
    transformPastedHTML: (html) => html.replace(/<\/t[dh]\s*>(?=\s*<t[dh][\s>])/gi, ' | $&'),
    transformPasted: (slice, visning) => tilpass(slice, visning.state.selection.$from),
  },
});
