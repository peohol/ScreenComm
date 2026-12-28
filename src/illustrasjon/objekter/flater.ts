import type { ObjektAv } from '../../dokument/skjema';
import { trefferRekt } from '../../geometri/treff';
import type { Objektregler } from './regler';
import { ALLE_SIDER, draRekt, flyttRekt, HJORNER, rekthaandtak, siktRekt } from './rekthaandtak';

/** Sladd er alltid helt dekkende og har ikke noe utseende å velge. */
export const sladd: Objektregler<ObjektAv<'sladd'>> = {
  navn: () => 'Sladd',
  verktoy: () => 'sladd',
  flytt: (o, dx, dy) => ({ ...o, rekt: flyttRekt(o.rekt, dx, dy) }),
  dra: (o, id, til, laast) => ({ ...o, rekt: draRekt(o.rekt, id, til, laast) }),
  sikt: (o, id, til, laast) => siktRekt(o.rekt, id, til, laast),
  haandtak: (o) => rekthaandtak(o.rekt, ALLE_SIDER),
  treffer: (o, p, margin) => trefferRekt(p, o.rekt, margin, true),
  utseende: () => ({}),
  medUtseende: (o) => o,
};

/** Det forstørrede bildet flyttes og skaleres uten å endre hva det viser. */
export const utsnitt: Objektregler<ObjektAv<'utsnitt'>> = {
  navn: () => 'Forstørret utsnitt',
  verktoy: () => 'utsnitt',
  flytt: (o, dx, dy) => ({ ...o, maal: flyttRekt(o.maal, dx, dy) }),
  // Sideforholdet er alltid låst, ellers blir detaljen fortegnet.
  dra: (o, id, til) => {
    const maal = draRekt(o.maal, id, til, true);
    return maal.bredde > 0 && maal.hoyde > 0 ? { ...o, maal } : o;
  },
  sikt: (o, id, til) => siktRekt(o.maal, id, til, true),
  haandtak: (o) => rekthaandtak(o.maal, HJORNER),
  treffer: (o, p, margin) => trefferRekt(p, o.maal, margin, true),
  utseende: (o, { punkt }) => ({
    farge: o.ramme.farge,
    tykkelse: o.ramme.tykkelse / punkt,
    dekkevne: o.dekkevne,
  }),
  medUtseende: (o, { farge, tykkelse, dekkevne = o.dekkevne }, { punkt }) => ({
    ...o,
    dekkevne,
    ramme: {
      farge: farge ?? o.ramme.farge,
      tykkelse: tykkelse === undefined ? o.ramme.tykkelse : tykkelse * punkt,
    },
  }),
};
