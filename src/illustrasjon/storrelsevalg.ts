import type { Command, EditorState } from 'prosemirror-state';
import type { Illustrasjonsplass } from '../geometri/plass';
import { avledetAv } from '../redigering/avledet';
import { aktivIllustrasjon, tegneendring } from './tilstand';

/** Bredden bildet vises med på arket. Er noe annet enn zoom, og en del av dokumentet. */
export const MINSTE_ANDEL = 0.1;

export const andelAvArket = (bredde: number, { storsteBredde }: Illustrasjonsplass): number =>
  bredde / storsteBredde;

/** Den valgte størrelsen som andel av tekstbredden, eller null når den er automatisk. */
export function valgtStorrelse(state: EditorState): number | null {
  const ill = aktivIllustrasjon(state);
  const plass = ill && avledetAv(state).ombryting.plass.get(ill.id);
  return plass && ill.visningsbredde !== null ? andelAvArket(ill.visningsbredde, plass) : null;
}

/** Velger bredden på arket. null gir naturlig størrelse, eller hele bredden når bildet er større. */
export const settStorrelse =
  (andel: number | null): Command =>
  (state, dispatch) => {
    const ill = aktivIllustrasjon(state);
    const plass = ill && avledetAv(state).ombryting.plass.get(ill.id);
    if (!plass) return false;
    const visningsbredde =
      andel && Math.max(MINSTE_ANDEL, Math.min(andel, 1)) * plass.storsteBredde;
    dispatch?.(tegneendring(state, ill.id, (naa) => ({ ...naa, visningsbredde }), {}));
    return true;
  };
