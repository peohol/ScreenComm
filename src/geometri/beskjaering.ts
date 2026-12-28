import { bunn, hoyre, likeRekter } from '../dokument/rekt';
import type { Illustrasjon, Punkt, Rekt } from '../dokument/skjema';

/** Det minste utsnittet det går an å beskjære til, i kildepiksler. */
const MINSTE_SIDE = 8;

export const heleBildet = ({ kildestorrelse }: Pick<Illustrasjon, 'kildestorrelse'>): Rekt => ({
  x: 0,
  y: 0,
  ...kildestorrelse,
});

/** Nærmeste punkt på bildet. En kommentar utenfor det synlige bildet ville blitt borte. */
export const paaBildet = ({ x, y }: Punkt, bilde: Rekt): Punkt => ({
  x: Math.min(Math.max(x, bilde.x), hoyre(bilde)),
  y: Math.min(Math.max(y, bilde.y), bunn(bilde)),
});

export const erBeskaaret = (ill: Illustrasjon): boolean =>
  !likeRekter(ill.beskjaering, heleBildet(ill));

/**
 * Bildet beskåret til hele piksler innenfor originalen. Er størrelsen på arket valgt, beholder
 * innholdet den: et smalere utsnitt blir smalere på arket, og ikke forstørret.
 */
export function medBeskjaering(ill: Illustrasjon, onsket: Rekt): Illustrasjon {
  const { bredde: b, hoyde: h } = ill.kildestorrelse;
  const [x, bredde] = innenfor(onsket.x, onsket.bredde, b);
  const [y, hoyde] = innenfor(onsket.y, onsket.hoyde, h);
  const beskjaering = { x, y, bredde, hoyde };
  if (likeRekter(beskjaering, ill.beskjaering)) return ill;
  const visningsbredde =
    ill.visningsbredde && (ill.visningsbredde * bredde) / ill.beskjaering.bredde;
  return { ...ill, beskjaering, visningsbredde };
}

function innenfor(fra: number, lengde: number, maks: number): [start: number, lengde: number] {
  const minst = Math.min(MINSTE_SIDE, maks);
  const start = Math.max(0, Math.min(Math.round(fra), maks - minst));
  const slutt = Math.max(start + minst, Math.min(Math.round(fra + lengde), maks));
  return [start, slutt - start];
}

/** Flytter utsnittet uten å endre størrelsen. Det stopper ved kanten av originalen. */
export function flyttBeskjaering(ill: Illustrasjon, dx: number, dy: number): Illustrasjon {
  const { x, y, bredde, hoyde } = ill.beskjaering;
  const { kildestorrelse: k } = ill;
  return medBeskjaering(ill, {
    x: Math.max(0, Math.min(x + dx, k.bredde - bredde)),
    y: Math.max(0, Math.min(y + dy, k.hoyde - hoyde)),
    bredde,
    hoyde,
  });
}
