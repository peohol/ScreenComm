import { deleteSelection } from 'prosemirror-commands';
import { closeHistory } from 'prosemirror-history';
import {
  type Command,
  type EditorState,
  NodeSelection,
  Plugin,
  type Transaction,
} from 'prosemirror-state';
import { medNyeIder } from '../dokument/lag';
import { finnIllustrasjon } from './historikk';
import { erIllustrasjon, illustrasjonI } from './skjema';

/** Flytter hele illustrasjonen til en grense mellom to blokker, i ett angretrinn. */
export function flyttIllustrasjon(state: EditorState, id: string, til: number): Transaction | null {
  const fra = finnIllustrasjon(state, id)?.pos;
  const node = fra === undefined ? null : state.doc.nodeAt(fra);
  if (fra === undefined || !node || til === fra || til === fra + node.nodeSize) return null;
  const tr = state.tr.delete(fra, fra + node.nodeSize);
  const sted = tr.mapping.map(til);
  tr.insert(sted, node).setSelection(NodeSelection.create(tr.doc, sted)).scrollIntoView();
  return closeHistory(tr);
}

const valgtIllustrasjon = ({ selection }: EditorState): NodeSelection | null =>
  selection instanceof NodeSelection && erIllustrasjon(selection.node) ? selection : null;

export const slettValgt: Command = (state, dispatch) =>
  valgtIllustrasjon(state) !== null && deleteSelection(state, dispatch);

/** Flytter den valgte illustrasjonen forbi blokken over eller under. */
const flyttForbi =
  (retning: 'opp' | 'ned'): Command =>
  (state, dispatch) => {
    const selection = valgtIllustrasjon(state);
    if (!selection) return false;
    const { $from, $to } = selection;
    const nabo = retning === 'opp' ? $from.nodeBefore : $to.nodeAfter;
    if (!nabo) return false;
    const til = retning === 'opp' ? selection.from - nabo.nodeSize : selection.to + nabo.nodeSize;
    const tr = flyttIllustrasjon(state, illustrasjonI(selection.node).id, til);
    if (tr) dispatch?.(tr);
    return tr !== null;
  };

export const flyttOpp = flyttForbi('opp');
export const flyttNed = flyttForbi('ned');

/**
 * Samme illustrasjon kan aldri stå to ganger i dokumentet. Kopien får nye id-er i samme
 * angretrinn, uansett om den kom fra utklippstavlen eller et drag.
 */
export const unikeIder = new Plugin({
  appendTransaction(transaksjoner, forrige, state) {
    if (!transaksjoner.some((tr) => tr.docChanged)) return null;
    const steder = new Map<string, number[]>();
    state.doc.forEach((node, pos) => {
      if (!erIllustrasjon(node)) return;
      const { id } = illustrasjonI(node);
      steder.set(id, [...(steder.get(id) ?? []), pos]);
    });
    const { tr } = state;
    for (const [id, like] of steder) {
      if (like.length < 2) continue;
      const var_ = finnIllustrasjon(forrige, id)?.pos;
      const na = transaksjoner.reduce((pos, t) => t.mapping.map(pos), var_ ?? -1);
      const original = var_ !== undefined && like.includes(na) ? na : like[0];
      for (const pos of like) {
        if (pos === original) continue;
        const node = state.doc.nodeAt(pos);
        if (node) tr.setNodeAttribute(pos, 'data', medNyeIder(illustrasjonI(node)));
      }
    }
    return tr.docChanged ? tr : null;
  },
});
