import type { Punkt, Rekt } from '../dokument/skjema';

/**
 * Lik skalering og forskyvning fra ett koordinatsystem til et annet. All omregning mellom
 * kildepiksler, ark, skjerm og eksport skal gå gjennom denne: visning = kilde × skala + (dx, dy).
 */
export interface Avbildning {
  skala: number;
  dx: number;
  dy: number;
}

/** Avbildningen som legger `kilde` sitt øvre venstre hjørne i `mal`. */
export const plasser = (kilde: Punkt, skala: number, mal: Punkt = { x: 0, y: 0 }): Avbildning => ({
  skala,
  dx: mal.x - kilde.x * skala,
  dy: mal.y - kilde.y * skala,
});

export const punktTil = (a: Avbildning, p: Punkt): Punkt => ({
  x: p.x * a.skala + a.dx,
  y: p.y * a.skala + a.dy,
});

export const punktFra = (a: Avbildning, p: Punkt): Punkt => ({
  x: (p.x - a.dx) / a.skala,
  y: (p.y - a.dy) / a.skala,
});

export const rektTil = (a: Avbildning, r: Rekt): Rekt => ({
  ...punktTil(a, r),
  bredde: r.bredde * a.skala,
  hoyde: r.hoyde * a.skala,
});

/** Først `forst`, deretter `sa`. */
export const kjede = (forst: Avbildning, sa: Avbildning): Avbildning => ({
  skala: forst.skala * sa.skala,
  dx: forst.dx * sa.skala + sa.dx,
  dy: forst.dy * sa.skala + sa.dy,
});

/** Endrer skalaen, men holder punktet `fast` (i visningen) i ro. Brukes til zoom rundt pekeren. */
export const zoomRundt = (a: Avbildning, fast: Punkt, nySkala: number): Avbildning =>
  plasser(punktFra(a, fast), nySkala, fast);
