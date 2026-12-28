import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { listenumre, type Nummerering, nummerer } from '../dokument/nummerering';
import type { Sideretning } from '../dokument/skjema';
import { synligeIllustrasjoner, synligInnhold } from '../geometri/innhold';
import type { Synlighet } from '../geometri/synlighet';
import { type Ark, arkmaal, type Ombryting, ombryt } from '../gjengivelse/ombryting';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { type Innhold, tilInnhold } from './omforming';
import { skjema } from './skjema';

/** Alt som regnes ut fra dokumentet og vises sammen med det. */
export interface Avledet {
  innhold: Innhold;
  /** Det som er igjen av hver illustrasjon etter beskjæring og sladding, etter id. */
  synlighet: ReadonlyMap<string, Synlighet>;
  ombryting: Ombryting;
  /** Samme numre som i alt som deles. Kommentarer som er skåret bort, har ikke noe nummer. */
  nummerering: Nummerering;
  dekorasjoner: DecorationSet;
}

/** Luften mellom to ark på skjermen, i punkt. */
export const ARKLUFT = 18;

const nokkel = new PluginKey<Avledet>('avledet');

/** Holder sideinndeling, numre og sideskift i takt med hver endring i dokumentet. */
export const avledet = (maaler: Tekstmaaler) =>
  new Plugin<Avledet>({
    key: nokkel,
    state: {
      init: (_, { doc }) => regnUt(doc, maaler),
      apply: (tr, forrige) => (tr.docChanged ? regnUt(tr.doc, maaler) : forrige),
    },
    props: { decorations: (state) => nokkel.getState(state)?.dekorasjoner },
  });

export const avledetAv = (state: Parameters<typeof nokkel.getState>[0]): Avledet => {
  const verdi = nokkel.getState(state);
  if (!verdi) throw new Error('Redigeringen mangler sideinndeling');
  return verdi;
};

function regnUt(doc: Node, maaler: Tekstmaaler): Avledet {
  const innhold = tilInnhold(doc);
  const synlig = synligInnhold(innhold);
  const ombryting = ombryt(synlig, maaler);
  return {
    innhold,
    synlighet: synligeIllustrasjoner(innhold.blokker),
    ombryting,
    nummerering: nummerer(synlig.blokker),
    dekorasjoner: DecorationSet.create(doc, [
      ...listemerker(doc, innhold),
      ...sideretninger(doc),
      ...arkskiller(doc, ombryting.ark),
    ]),
  };
}

function listemerker(doc: Node, { blokker }: Innhold): Decoration[] {
  const numre = listenumre(blokker);
  const merker: Decoration[] = [];
  doc.forEach((node, pos, i) => {
    const nummer = numre.get(i);
    if (nummer === undefined) return;
    merker.push(Decoration.node(pos, pos + node.nodeSize, { 'data-merke': `${nummer}.` }));
  });
  return merker;
}

function sideretninger(doc: Node): Decoration[] {
  let retning: Sideretning = doc.attrs.retning;
  const merker: Decoration[] = [];
  doc.forEach((node, pos) => {
    if (node.type === skjema.nodes.sideskift) retning = node.attrs.retning;
    if (retning === 'liggende') {
      merker.push(Decoration.node(pos, pos + node.nodeSize, { 'data-retning': retning }));
    }
  });
  return merker;
}

/** Fra slutten av innholdet på ett ark til toppen av innholdet på det neste, i punkt. */
export function arkskille(ark: Ark): number {
  const { marg, flate } = arkmaal(ark.retning);
  return flate.hoyde - ark.brukt + marg.bunn + ARKLUFT + marg.topp;
}

/** Høyden på et arkskille, med rettingen fra `rettArkskiller`. */
export const skillehoyde = (punkt: number) => `calc(${punkt}pt + var(--retting, 0px))`;

function arkskiller(doc: Node, ark: readonly Ark[]): Decoration[] {
  const posisjoner: number[] = [];
  doc.forEach((_, pos) => {
    posisjoner.push(pos);
  });
  return ark.slice(1).flatMap(({ start }, i): Decoration[] => {
    // Midt i en kommentarliste tegner illustrasjonen skillet selv.
    if (start.kommentarId !== null) return [];
    const blokk = posisjoner[start.blokk] ?? doc.content.size;
    const hoyde = arkskille(ark[i] as Ark);
    const inni = start.tegn > 0;
    return [
      Decoration.widget(inni ? blokk + 1 + start.tegn : blokk, () => lagSkille(hoyde, inni), {
        side: -1,
        key: `ark-${i}-${hoyde}-${inni}`,
        ignoreSelection: true,
      }),
    ];
  });
}

function lagSkille(hoyde: number, inni: boolean): HTMLElement {
  const e = document.createElement(inni ? 'span' : 'div');
  e.className = 'arkskille';
  e.contentEditable = 'false';
  e.style.height = skillehoyde(hoyde);
  return e;
}
