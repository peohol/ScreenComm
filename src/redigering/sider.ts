import type { Node } from 'prosemirror-model';
import {
  type Command,
  type EditorState,
  NodeSelection,
  TextSelection,
  type Transaction,
} from 'prosemirror-state';
import type { Sideretning } from '../dokument/skjema';
import { settInnBlokk } from './innsetting';
import { skjema } from './skjema';

/** Delen av dokumentet mellom to sideskift. `pos` er sideskiftet foran, eller null for den første. */
export interface Seksjon {
  pos: number | null;
  retning: Sideretning;
}

const erSideskift = (node: Node): boolean => node.type === skjema.nodes.sideskift;

const nyttSideskift = (retning: Sideretning) => skjema.node('sideskift', { retning });

/** Seksjonen med utvalget. Er selve sideskiftet valgt, gjelder den som begynner der. */
export function gjeldendeSeksjon({ doc, selection }: EditorState): Seksjon {
  let seksjon: Seksjon = { pos: null, retning: doc.attrs.retning };
  doc.forEach((node, pos) => {
    if (pos <= selection.from && erSideskift(node)) seksjon = { pos, retning: node.attrs.retning };
  });
  return seksjon;
}

const medRetning = (tr: Transaction, { pos }: Seksjon, retning: Sideretning) =>
  pos === null
    ? tr.setDocAttribute('retning', retning)
    : tr.setNodeAttribute(pos, 'retning', retning);

/** Deler avsnittet og fortsetter øverst på et nytt ark. Et valgt bilde flyttes til det nye arket. */
export const settInnSideskift: Command = (state, dispatch) => {
  if (!dispatch) return true;
  const { retning } = gjeldendeSeksjon(state);
  const { tr, selection } = state;
  if (selection instanceof NodeSelection) {
    tr.insert(selection.from, nyttSideskift(retning));
  } else {
    tr.deleteSelection();
    const pos = settInnBlokk(tr, tr.selection.from, nyttSideskift(retning));
    tr.setSelection(TextSelection.create(tr.doc, pos + 2));
  }
  dispatch(tr.scrollIntoView());
  return true;
};

/** Fjerner skiftet seksjonen begynner med. Innholdet får da retningen til seksjonen foran. */
export const fjernSideskift: Command = (state, dispatch) => {
  const { pos } = gjeldendeSeksjon(state);
  if (pos === null) return false;
  dispatch?.(state.tr.delete(pos, pos + 1).scrollIntoView());
  return true;
};

/** Gjelder hele seksjonen, altså frem til neste sideskift. */
export const settRetning =
  (retning: Sideretning): Command =>
  (state, dispatch) => {
    const seksjon = gjeldendeSeksjon(state);
    if (seksjon.retning !== retning) dispatch?.(medRetning(state.tr, seksjon, retning));
    return true;
  };

/** Legger det valgte bildet alene på et liggende ark, og går tilbake til stående etterpå. */
export const liggendeArkForBildet: Command = (state, dispatch) => {
  const { selection, doc } = state;
  const seksjon = gjeldendeSeksjon(state);
  if (!(selection instanceof NodeSelection) || selection.node.type !== skjema.nodes.illustrasjon) {
    return false;
  }
  if (seksjon.retning === 'liggende') return false;
  const { tr } = state;
  const { from, to } = selection;
  // Et tomt avsnitt til slutt skal ikke havne alene på et eget ark.
  const etter = doc.resolve(to).nodeAfter;
  const sluttHer =
    !etter ||
    erSideskift(etter) ||
    (etter.content.size === 0 && to + etter.nodeSize === doc.content.size);
  if (!sluttHer) tr.insert(to, nyttSideskift(seksjon.retning));
  const foran = doc.resolve(from).nodeBefore;
  if (!foran || erSideskift(foran)) medRetning(tr, seksjon, 'liggende');
  else tr.insert(from, nyttSideskift('liggende'));
  tr.setSelection(NodeSelection.create(tr.doc, tr.mapping.map(from)));
  dispatch?.(tr.scrollIntoView());
  return true;
};
