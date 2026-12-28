import { closeHistory, redo, undo } from 'prosemirror-history';
import type { Node } from 'prosemirror-model';
import {
  type Command,
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  type Transaction,
} from 'prosemirror-state';
import type { Illustrasjon } from '../dokument/skjema';
import { erIllustrasjon, illustrasjonI, skjema } from './skjema';

/**
 * Hvordan endringen havner i angrehistorikken. 'nytt' gir alltid et eget trinn. Med en nøkkel,
 * for eksempel `tekst:<id>`, slås tett påfølgende endringer med samme nøkkel sammen, slik
 * tastetrykk i vanlig tekst gjør.
 */
export type Angretrinn = 'nytt' | { samle: string };

const nokkel = new PluginKey<string | null>('angretrinn');

/** Husker nøkkelen til forrige endring, slik at neste vet om den hører til samme trinn. */
export const angretrinn = new Plugin<string | null>({
  key: nokkel,
  state: {
    init: () => null,
    apply: (tr, forrige) => (tr.docChanged ? (tr.getMeta(nokkel) ?? null) : forrige),
  },
});

export function finnIllustrasjon(
  state: EditorState,
  id: string,
): { pos: number; illustrasjon: Illustrasjon } | null {
  let funnet: { pos: number; illustrasjon: Illustrasjon } | null = null;
  state.doc.forEach((node, pos) => {
    if (erIllustrasjon(node) && illustrasjonI(node).id === id) {
      funnet = { pos, illustrasjon: illustrasjonI(node) };
    }
  });
  return funnet;
}

const bilderekke = (doc: Node) =>
  doc.children
    .filter(erIllustrasjon)
    .map((node) => illustrasjonI(node).id)
    .join();

/** Om bilder er satt inn, flyttet eller fjernet. Endringer i et bilde teller ikke. */
export const endrerBilderekken = (tr: Transaction): boolean =>
  tr.docChanged && bilderekke(tr.before) !== bilderekke(tr.doc);

/**
 * Bytter ut verdien til en illustrasjon. Hele noden erstattes, fordi angrehistorikken da kjenner
 * igjen nabosteg og kan slå dem sammen. Returnerer null når ingenting ble endret.
 */
export function illustrasjonsendring(
  state: EditorState,
  id: string,
  endre: (illustrasjon: Illustrasjon) => Illustrasjon,
  trinn: Angretrinn,
): Transaction | null {
  const funnet = finnIllustrasjon(state, id);
  if (!funnet) return null;
  const data = endre(funnet.illustrasjon);
  return data === funnet.illustrasjon ? null : byttIllustrasjoner(state, [data], trinn);
}

/** Setter inn nye verdier for illustrasjonene med samme id, i ett angretrinn. */
export function byttIllustrasjoner(
  state: EditorState,
  nye: readonly Illustrasjon[],
  trinn: Angretrinn,
): Transaction {
  const { tr, selection } = state;
  for (const data of nye) {
    const pos = finnIllustrasjon(state, data.id)?.pos;
    if (pos === undefined) continue;
    tr.replaceWith(pos, pos + 1, skjema.node('illustrasjon', { data }));
  }
  if (selection instanceof NodeSelection) {
    tr.setSelection(NodeSelection.create(tr.doc, selection.from));
  }

  const samle = trinn === 'nytt' ? null : trinn.samle;
  if (samle === null || samle !== nokkel.getState(state)) closeHistory(tr);
  return tr.setMeta(nokkel, samle);
}

/**
 * Historikken setter markøren ved siden av det som ble endret. Var det et bilde, skal det være
 * valgt, ellers faller brukeren ut av bildet og kommentaren midt i en rekke angringer.
 */
const medBildevalg =
  (kommando: Command): Command =>
  (state, send, visning) =>
    kommando(
      state,
      send &&
        ((tr) => {
          let endret: { fra: number; til: number } | null = null;
          tr.mapping.maps.at(-1)?.forEach((_, __, fra, til) => {
            endret = { fra, til };
          });
          send(velgBildeI(tr, endret));
        }),
      visning,
    );

function velgBildeI(tr: Transaction, omraade: { fra: number; til: number } | null): Transaction {
  const node = omraade && tr.doc.nodeAt(omraade.fra);
  return node && erIllustrasjon(node) && omraade.til === omraade.fra + node.nodeSize
    ? tr.setSelection(NodeSelection.create(tr.doc, omraade.fra))
    : tr;
}

export const angre = medBildevalg(undo);
export const gjorOm = medBildevalg(redo);
