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

/** Fra en valgt blokk til skriving rett under den. */
export function fortsettUnder(state: EditorState, dispatch?: (tr: Transaction) => void): boolean {
  const { selection } = state;
  if (!(selection instanceof NodeSelection) || !selection.node.isBlock) return false;
  if (dispatch) {
    const { tr } = state;
    if (!tr.doc.resolve(selection.to).nodeAfter?.isTextblock) {
      tr.insert(selection.to, skjema.node('avsnitt'));
    }
    dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.to + 1)).scrollIntoView());
  }
  return true;
}

type Hendelse = { id: string; pos: number | null };
const nokkel = new PluginKey<DecorationSet>('plassholdere');

const finn = (sett: DecorationSet | undefined, id: string) =>
  sett?.find(undefined, undefined, (s) => s.id === id) ?? [];

/**
 * Holder av plassen til bilder som klargjøres. Plassen følger teksten når brukeren skriver videre
 * i mellomtiden, og forsvinner hvis dokumentet byttes ut.
 */
export const plassholdere = new Plugin<DecorationSet>({
  key: nokkel,
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, sett) => {
      const flyttet = sett.map(tr.mapping, tr.doc);
      const hendelse: Hendelse | undefined = tr.getMeta(nokkel);
      if (!hendelse) return flyttet;
      const { id, pos } = hendelse;
      const uten = flyttet.remove(finn(flyttet, id));
      return pos === null
        ? uten
        : uten.add(tr.doc, [Decoration.widget(pos, lagMerke, { id, side: -1 })]);
    },
  },
  props: { decorations: (state) => nokkel.getState(state) },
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
 * null når plassen er borte.
 */
export function fyllPlass(state: EditorState, id: string, node: Node): Transaction | null {
  const [plass] = finn(nokkel.getState(state), id);
  if (!plass) return null;
  const { selection } = state;
  const venter =
    selection.to === plass.from && (selection.empty || selection instanceof NodeSelection);
  const { tr } = state;
  const sted = settInnBlokk(tr, plass.from, node);
  if (venter) tr.setSelection(NodeSelection.create(tr.doc, sted)).scrollIntoView();
  return closeHistory(tr).setMeta(nokkel, { id, pos: sted + node.nodeSize } satisfies Hendelse);
}
