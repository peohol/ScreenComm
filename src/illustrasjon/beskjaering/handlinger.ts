import type { Command, EditorState } from 'prosemirror-state';
import type { Illustrasjon } from '../../dokument/skjema';
import {
  erBeskaaret,
  flyttBeskjaering,
  heleBildet,
  medBeskjaering,
} from '../../geometri/beskjaering';
import type { Angretrinn } from '../../redigering/historikk';
import { draRekt, rekthaandtak } from '../objekter/rekthaandtak';
import {
  aktivIllustrasjon,
  INGEN_VALGT,
  settTegning,
  type Tegneendring,
  tegneendring,
  tegningAv,
} from '../tilstand';

export const beskjaerer = (state: EditorState): boolean =>
  aktivIllustrasjon(state) !== null && tegningAv(state).beskjaerer;

/** Slår beskjæringen av og på. Hvert drag er allerede lagret, så det er ingenting å bekrefte. */
export const vekslBeskjaering: Command = (state, dispatch, visning) => {
  if (!aktivIllustrasjon(state)) return false;
  dispatch?.(settTegning(state.tr, { ...INGEN_VALGT, beskjaerer: !beskjaerer(state) }));
  // Knappen som ble brukt, forsvinner med verktøylinjen den sto i.
  if (dispatch) visning?.focus();
  return true;
};

export const avsluttBeskjaering: Command = (state, dispatch, visning) =>
  beskjaerer(state) && vekslBeskjaering(state, dispatch, visning);

export const nullstillBeskjaering: Command = (state, dispatch) => {
  const ill = aktivIllustrasjon(state);
  if (!ill || !erBeskaaret(ill)) return false;
  dispatch?.(tegneendring(state, ill.id, (naa) => medBeskjaering(naa, heleBildet(naa))));
  return true;
};

/** Ferdig drag. Kanten som ble dratt, beholder fokus, så den kan finjusteres med piltastene. */
export const settBeskjaering =
  (id: string, { beskjaering }: Illustrasjon, tegning: Tegneendring, trinn?: Angretrinn): Command =>
  (state, dispatch) => {
    dispatch?.(tegneendring(state, id, (naa) => medBeskjaering(naa, beskjaering), tegning, trinn));
    return true;
  };

export const velgKant =
  (haandtak: string | null): Command =>
  (state, dispatch) => {
    dispatch?.(settTegning(state.tr, { haandtak }));
    return true;
  };

/** Piltastene flytter kanten som har fokus, ellers hele utsnittet. */
export const flyttMedPil =
  (dx: number, dy: number): Command =>
  (state, dispatch) => {
    const ill = beskjaerer(state) ? aktivIllustrasjon(state) : null;
    if (!ill) return false;
    const { haandtak } = tegningAv(state);
    const kant = rekthaandtak(ill.beskjaering).find((h) => h.id === haandtak);
    const ny = kant
      ? medBeskjaering(
          ill,
          draRekt(ill.beskjaering, kant.id, { x: kant.punkt.x + dx, y: kant.punkt.y + dy }, false),
        )
      : flyttBeskjaering(ill, dx, dy);
    return settBeskjaering(
      ill.id,
      ny,
      {},
      { samle: `beskjaer:${ill.id}:${haandtak ?? ''}` },
    )(state, dispatch);
  };
