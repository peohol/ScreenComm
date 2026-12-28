import { mellom, snitt } from '../../dokument/rekt';
import type { ObjektAv } from '../../dokument/skjema';
import { laasKvadrat } from '../../geometri/laas';
import { trefferRekt } from '../../geometri/treff';
import type { Objektregler, Verktoy } from './regler';
import { ALLE_SIDER, draRekt, flyttRekt, rekthaandtak } from './rekthaandtak';

/** Sladd er alltid helt dekkende og har ikke noe utseende å velge. */
export const sladd: Objektregler<ObjektAv<'sladd'>> = {
  navn: () => 'Sladd',
  verktoy: () => 'sladd',
  flytt: (o, dx, dy) => ({ ...o, rekt: flyttRekt(o.rekt, dx, dy) }),
  dra: (o, id, til, laast) => ({ ...o, rekt: draRekt(o.rekt, id, til, laast) }),
  haandtak: (o) => rekthaandtak(o.rekt, ALLE_SIDER),
  treffer: (o, p, margin) => trefferRekt(p, o.rekt, margin, true),
  utseende: () => ({}),
  medUtseende: (o) => o,
};

export const sladdeverktoyet: Verktoy = {
  id: 'sladd',
  navn: 'Sladd',
  ikon: 'sladd',
  egenskaper: [],
  standard: {},
  engangs: true,
  lag: (punkter, { id, laast, punkt, original }) => {
    const [fra] = punkter;
    const til = punkter.at(-1) ?? fra;
    // Hele originalen, ikke bare utsnittet: det som kommer frem igjen, er da også dekket.
    const rekt = snitt(mellom(fra, laast ? laasKvadrat(fra, til) : til), {
      x: 0,
      y: 0,
      ...original,
    });
    return rekt && rekt.bredde >= punkt && rekt.hoyde >= punkt ? { id, type: 'sladd', rekt } : null;
  },
};
