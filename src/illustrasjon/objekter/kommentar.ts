import { bunn, harPunkt, hoyre } from '../../dokument/rekt';
import type { Punkt, Rekt } from '../../dokument/skjema';
import { pluss } from '../../geometri/laas';
import { iKorthet, type Nummermarkor, type Objektregler, type Verktoy } from './regler';

/** Nærmeste punkt på bildet. En kommentar utenfor det synlige bildet ville blitt borte. */
export const paaBildet = ({ x, y }: Punkt, bilde: Rekt): Punkt => ({
  x: Math.min(Math.max(x, bilde.x), hoyre(bilde)),
  y: Math.min(Math.max(y, bilde.y), bunn(bilde)),
});

export const kommentar: Objektregler<Nummermarkor> = {
  navn: ({ tekst }) => (tekst.trim() ? `Kommentar ${iKorthet(tekst)}` : 'Kommentar uten tekst'),
  verktoy: () => nummermarkor.id,
  flytt: (o, dx, dy) => ({ ...o, punkt: pluss(o.punkt, dx, dy) }),
  treffer: ({ punkt }, p, margin) => Math.hypot(p.x - punkt.x, p.y - punkt.y) <= margin,
  haandtak: () => [],
  dra: (o) => o,
  utseende: ({ farge }) => ({ farge }),
  medUtseende: (o, { farge = o.farge }) => ({ ...o, farge }),
};

export const nummermarkor: Verktoy = {
  id: 'nummermarkor',
  navn: 'Nummerert kommentar',
  ikon: 'nummermarkor',
  egenskaper: ['farge'],
  standard: {},
  klikk: true,
  sikt: (_fra, til, _laast, bilde) => paaBildet(til, bilde),
  // Markøren følger pekeren til den slippes, så punktet kan finjusteres.
  lag: (punkter, { id, illustrasjon: { beskjaering }, utseende: { farge } }) => {
    const [forste] = punkter;
    if (!harPunkt(beskjaering, forste)) return null;
    const punkt = paaBildet(punkter.at(-1) ?? forste, beskjaering);
    return { type: 'kommentar', id, punkt, tekst: '', farge };
  },
};
