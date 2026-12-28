import { closeHistory } from 'prosemirror-history';
import type { Node, Slice } from 'prosemirror-model';
import {
  type Command,
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type Transaction,
} from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { erIllustrasjon, skjema } from './skjema';
import { FORMATER } from './utklipp';

/** Et tomt avsnitt til å skrive i under et bilde. Fortsetter listen når bildet står i en. */
export function nyttAvsnitt(doc: Node, pos: number): Node {
  const over = doc.children
    .slice(0, doc.resolve(pos).index(0))
    .findLast((b): boolean => !erIllustrasjon(b));
  return skjema.node('avsnitt', { liste: over?.attrs.liste ?? null });
}

/**
 * Setter en blokk inn ved en posisjon og deler avsnittet når posisjonen er midt i det. Det er
 * alltid et avsnitt etter blokken å skrive videre i. Returnerer posisjonen blokken fikk.
 */
export function settInnBlokk(tr: Transaction, pos: number, node: Node): number {
  const $pos = tr.doc.resolve(pos);
  let sted = pos;
  if ($pos.depth > 0) {
    // Et tomt avsnitt blir stående under blokken, klart til å skrives i.
    if ($pos.parentOffset === 0) sted = $pos.before(1);
    else if ($pos.parentOffset === $pos.parent.content.size) sted = $pos.after(1);
    else {
      tr.split(pos);
      sted = pos + 1;
    }
  }
  tr.insert(sted, node);
  const etter = sted + node.nodeSize;
  if (!tr.doc.resolve(etter).nodeAfter?.isTextblock) tr.insert(etter, nyttAvsnitt(tr.doc, etter));
  return sted;
}

/** Flytter markøren fra en valgt blokk til et tomt avsnitt rett under, og aldri inn i annen tekst. */
function tilTekstUnder({ selection, tr }: EditorState): Transaction | null {
  if (!(selection instanceof NodeSelection) || !selection.node.isBlock) return null;
  const under = tr.doc.resolve(selection.to).nodeAfter;
  if (!under?.isTextblock || under.content.size > 0) {
    tr.insert(selection.to, nyttAvsnitt(tr.doc, selection.to));
  }
  return tr.setSelection(TextSelection.create(tr.doc, selection.to + 1)).scrollIntoView();
}

/** Fra en valgt blokk til skriving rett under den. */
export function fortsettUnder(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
  const tr = tilTekstUnder(state);
  if (tr) dispatch?.(tr);
  return tr !== null;
}

/**
 * Et bilde er valgt når det nettopp er limt inn. Da skal tekst som skrives eller limes inn, havne
 * under bildet, aldri erstatte det.
 */
export const skrivUnder = new Plugin({
  props: {
    handleTextInput: (view, _fra, _til, tekst) => {
      const tr = tilTekstUnder(view.state);
      if (tr) view.dispatch(tr.insertText(tekst));
      return tr !== null;
    },
    handleKeyDown: (view, { key, keyCode }) => {
      // Aksenttaster og skjermtastaturer skriver rett i siden, så markøren må flyttes på forhånd.
      if (key === 'Dead' || keyCode === 229) fortsettUnder(view.state, view.dispatch);
      return false;
    },
    handlePaste: (view, _, utsnitt) => {
      if (utsnitt.size > 0) fortsettUnder(view.state, view.dispatch);
      return false;
    },
  },
});

interface Plass {
  pos: number;
  /** Om bildet skal velges når det kommer. Usann når brukeren har gått videre imens. */
  velg: boolean;
}
type Plasser = ReadonlyMap<string, Plass>;
type Hendelse = { id: string; plass: Plass | null };
const nokkel = new PluginKey<Plasser>('plassholdere');

/**
 * Holder av plassen til bilder som klargjøres. Plassen følger teksten når brukeren skriver videre
 * i mellomtiden. Slettes innholdet rundt, blir den stående der det var, så bildet aldri uteblir.
 * Plassene forsvinner bare når dokumentet byttes ut.
 */
export const plassholdere = new Plugin<Plasser>({
  key: nokkel,
  state: {
    init: () => new Map(),
    apply: (tr, forrige, for_, etter) => {
      const hendelse: Hendelse | undefined = tr.getMeta(nokkel);
      const urort = !tr.docChanged && etter.selection.eq(for_.selection);
      if (!hendelse && (urort || forrige.size === 0)) return forrige;
      const fylt = hendelse && forrige.get(hendelse.id);
      let etterFylt = false;
      const plasser = new Map(
        [...forrige].map(([id, plass]): [string, Plass] => {
          etterFylt ||= id === hendelse?.id;
          // Limes flere bilder inn før det første er klart, kommer de etter hverandre.
          if (hendelse?.plass && etterFylt && plass.pos === fylt?.pos) {
            return [id, { ...plass, pos: hendelse.plass.pos }];
          }
          return [id, { pos: tr.mapping.map(plass.pos, -1), velg: plass.velg && urort }];
        }),
      );
      if (hendelse?.plass === null) plasser.delete(hendelse.id);
      else if (hendelse) plasser.set(hendelse.id, hendelse.plass);
      return plasser;
    },
  },
  props: {
    decorations: (state) =>
      DecorationSet.create(
        state.doc,
        [...(nokkel.getState(state) ?? [])].map(([id, { pos }]) =>
          Decoration.widget(pos, lagMerke, { key: id, side: -1 }),
        ),
      ),
  },
});

function lagMerke(): HTMLElement {
  const merke = document.createElement('span');
  merke.className = 'plassholder';
  return merke;
}

export const holdPlass = (state: EditorState, id: string, pos: number): Transaction =>
  state.tr.setMeta(nokkel, { id, plass: { pos, velg: true } } satisfies Hendelse);

export const slippPlass = (state: EditorState, id: string): Transaction =>
  state.tr.setMeta(nokkel, { id, plass: null } satisfies Hendelse);

function finnPlass(state: EditorState, id: string): Plass {
  const plass = nokkel.getState(state)?.get(id);
  if (plass === undefined) throw new Error('Plassen til bildet er ikke holdt av');
  return plass;
}

/**
 * Setter blokken inn på den avholdte plassen, i et eget angretrinn, og holder av plassen rett
 * etter til den neste. Blokken velges bare hvis brukeren ikke har gått videre i mellomtiden.
 */
export function fyllPlass(state: EditorState, id: string, node: Node): Transaction {
  const { pos, velg } = finnPlass(state, id);
  const { tr } = state;
  const sted = settInnBlokk(tr, pos, node);
  if (velg) tr.setSelection(NodeSelection.create(tr.doc, sted)).scrollIntoView();
  const neste = { pos: sted + node.nodeSize, velg };
  return closeHistory(tr).setMeta(nokkel, { id, plass: neste } satisfies Hendelse);
}

/** Setter flere blokker eller deler av avsnitt inn på den avholdte plassen, og slipper den. */
export function fyllPlassMedUtsnitt(state: EditorState, id: string, utsnitt: Slice): Transaction {
  const { pos } = finnPlass(state, id);
  const tr = state.tr.replaceRange(pos, pos, utsnitt).scrollIntoView();
  return tr.setMeta(nokkel, { id, plass: null } satisfies Hendelse);
}

type SettInn = (filer: readonly File[]) => Promise<void>;
const innsetter = new PluginKey<SettInn>('bildeinnsetting');

/** Gjør innsettingen tilgjengelig for kommandoer, som bare kjenner tilstanden. */
export const bildeinnsetting = (settInn: SettInn) =>
  new Plugin<SettInn>({ key: innsetter, state: { init: () => settInn, apply: (_, s) => s } });

/** Åpner filvelgeren. Må kalles rett fra et klikk eller tastetrykk. */
export const velgOgSettInnBilder: Command = (state, dispatch, view) => {
  const settInn = innsetter.getState(state);
  if (!settInn || !dispatch) return settInn !== undefined;
  const velger = document.createElement('input');
  velger.type = 'file';
  velger.multiple = true;
  velger.accept = FORMATER.join();
  velger.addEventListener('change', () => {
    view?.focus();
    void settInn([...(velger.files ?? [])]);
  });
  velger.click();
  return true;
};
