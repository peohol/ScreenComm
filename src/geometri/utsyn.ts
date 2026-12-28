import { bunn, hoyre, snitt } from '../dokument/rekt';
import type { Rekt, Storrelse } from '../dokument/skjema';
import { type Avbildning, plasser, punktFra } from './avbildning';
import type { Illustrasjonsplass } from './plass';

/**
 * Utsynet i den store redigeringsflaten er avbildningen fra kildepiksler til flaten, i
 * skjermpiksler. Bare den endres ved zoom og panorering, aldri noe i illustrasjonen.
 */

const TRINN = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32] as const;
const MINSTE = 0.05;
const STORSTE = 32;
/** Små bilder forstørres ikke mer enn dette for å fylle flaten. */
const STORSTE_TILPASNING = 3;
/** Luften rundt et tilpasset bilde. Øverst er det plass til tilbakeknappen. */
const LUFT = { side: 24, topp: 56, bunn: 24 };
/** Så mye av bildet blir alltid stående igjen i flaten. */
const IGJEN = 64;

const klem = (verdi: number, min: number, maks: number) => Math.max(min, Math.min(verdi, maks));

export const klemZoom = (skala: number): number => klem(skala, MINSTE, STORSTE);

/** Hele rammen, midt i flaten. */
export function tilpasset(ramme: Rekt, flate: Storrelse): Avbildning {
  const bredde = Math.max(1, flate.bredde - 2 * LUFT.side);
  const hoyde = Math.max(1, flate.hoyde - LUFT.topp - LUFT.bunn);
  const skala = klemZoom(Math.min(STORSTE_TILPASNING, bredde / ramme.bredde, hoyde / ramme.hoyde));
  return plasser(ramme, skala, {
    x: LUFT.side + (bredde - ramme.bredde * skala) / 2,
    y: LUFT.topp + (hoyde - ramme.hoyde * skala) / 2,
  });
}

/** Den delen av kilden, og plassen rundt den, som flaten viser. */
export const synligDel = (a: Avbildning, flate: Storrelse): Rekt => ({
  ...punktFra(a, { x: 0, y: 0 }),
  bredde: flate.bredde / a.skala,
  hoyde: flate.hoyde / a.skala,
});

/** Flytter utsynet så lite som mulig, slik at bildet ikke forsvinner helt ut av flaten. */
export function holdInne(a: Avbildning, ramme: Rekt, flate: Storrelse): Avbildning {
  const langs = (start: number, lengde: number, plass: number, d: number) => {
    const igjen = Math.min(IGJEN, plass / 2, lengde * a.skala);
    return klem(d, igjen - (start + lengde) * a.skala, plass - igjen - start * a.skala);
  };
  return {
    ...a,
    dx: langs(ramme.x, ramme.bredde, flate.bredde, a.dx),
    dy: langs(ramme.y, ramme.hoyde, flate.hoyde, a.dy),
  };
}

/** Flytter utsynet så lite som mulig, slik at rektangelet synes. Er det for stort, vises starten. */
export function vis(a: Avbildning, r: Rekt, flate: Storrelse, luft: number): Avbildning {
  const langs = (fra: number, til: number, plass: number, d: number) => {
    const [forst, sist] = [fra * a.skala + d, til * a.skala + d];
    if (forst < luft || sist - forst > plass - 2 * luft) return d + luft - forst;
    return sist > plass - luft ? d + plass - luft - sist : d;
  };
  return {
    ...a,
    dx: langs(r.x, hoyre(r), flate.bredde, a.dx),
    dy: langs(r.y, bunn(r), flate.hoyde, a.dy),
  };
}

export const erUtenfor = (a: Avbildning, r: Rekt, flate: Storrelse): boolean =>
  snitt(synligDel(a, flate), {
    ...r,
    // Et punkt og en vannrett strek har også en plass.
    bredde: Math.max(r.bredde, 1e-6),
    hoyde: Math.max(r.hoyde, 1e-6),
  }) === null;

/** Neste zoomtrinn inn (1) eller ut (-1). */
export const nesteTrinn = (skala: number, retning: 1 | -1): number | undefined =>
  retning > 0 ? TRINN.find((t) => t > skala * 1.01) : TRINN.findLast((t) => t < skala * 0.99);

const PUNKT_PER_PIKSEL = 72 / 96;

/**
 * Plassen slik tegneflaten leser den, når den fyller hele den store flaten: rammen er det som
 * synes, og ikke hele illustrasjonen. Målene på nye markeringer er de samme som på arket.
 */
export function plassIUtsyn(
  plass: Illustrasjonsplass,
  a: Avbildning,
  flate: Storrelse,
): Illustrasjonsplass {
  const ramme = synligDel(a, flate);
  return {
    ...plass,
    ramme,
    tilArk: plasser(ramme, a.skala * PUNKT_PER_PIKSEL),
    bredde: flate.bredde * PUNKT_PER_PIKSEL,
    hoyde: flate.hoyde * PUNKT_PER_PIKSEL,
  };
}
