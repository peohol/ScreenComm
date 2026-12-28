import { closeHistory } from 'prosemirror-history';
import type { Node } from 'prosemirror-model';
import {
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type Transaction,
} from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { skjema } from './skjema';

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
  if (!tr.doc.resolve(etter).nodeAfter?.isTextblock) tr.insert(etter, skjema.node('avsnitt'));
  return sted;
}

/** Flytter markøren fra en valgt blokk til begynnelsen av teksten rett under. */
function tilTekstUnder({ selection, tr }: EditorState): Transaction | null {
  if (!(selection instanceof NodeSelection) || !selection.node.isBlock) return null;
  if (!tr.doc.resolve(selection.to).nodeAfter?.isTextblock) {
    tr.insert(selection.to, skjema.node('avsnitt'));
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
    handlePaste: (view) => {
      fortsettUnder(view.state, view.dispatch);
      return false;
    },
  },
});

type Plasser = ReadonlyMap<string, number>;
type Hendelse = { id: string; pos: number | null };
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
    apply: (tr, forrige) => {
      const hendelse: Hendelse | undefined = tr.getMeta(nokkel);
      if (!hendelse && (!tr.docChanged || forrige.size === 0)) return forrige;
      const plasser = new Map([...forrige].map(([id, pos]) => [id, tr.mapping.map(pos, -1)]));
      if (hendelse?.pos === null) plasser.delete(hendelse.id);
      else if (hendelse) plasser.set(hendelse.id, hendelse.pos);
      return plasser;
    },
  },
  props: {
    decorations: (state) =>
      DecorationSet.create(
        state.doc,
        [...(nokkel.getState(state) ?? [])].map(([id, pos]) =>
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
  state.tr.setMeta(nokkel, { id, pos } satisfies Hendelse);

export const slippPlass = (state: EditorState, id: string): Transaction =>
  state.tr.setMeta(nokkel, { id, pos: null } satisfies Hendelse);

/**
 * Setter blokken inn på den avholdte plassen, i et eget angretrinn, og holder av plassen rett
 * etter til den neste. Blokken velges bare hvis brukeren ikke har gått videre i mellomtiden.
 */
export function fyllPlass(state: EditorState, id: string, node: Node): Transaction {
  const plass = nokkel.getState(state)?.get(id);
  if (plass === undefined) throw new Error('Plassen til bildet er ikke holdt av');
  const { selection } = state;
  const venter = selection.to === plass && (selection.empty || selection instanceof NodeSelection);
  const { tr } = state;
  const sted = settInnBlokk(tr, plass, node);
  if (venter) tr.setSelection(NodeSelection.create(tr.doc, sted)).scrollIntoView();
  return closeHistory(tr).setMeta(nokkel, { id, pos: sted + node.nodeSize } satisfies Hendelse);
}
