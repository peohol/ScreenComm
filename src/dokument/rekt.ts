import type { Punkt, Rekt } from './skjema';

export const hoyre = (r: Rekt): number => r.x + r.bredde;
export const bunn = (r: Rekt): number => r.y + r.hoyde;
export const senter = (r: Rekt): Punkt => ({ x: r.x + r.bredde / 2, y: r.y + r.hoyde / 2 });

/** Rektangelet mellom to vilkårlige hjørner, uansett dragretning. */
export function mellom(a: Punkt, b: Punkt): Rekt {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    bredde: Math.abs(a.x - b.x),
    hoyde: Math.abs(a.y - b.y),
  };
}

export const utvid = (r: Rekt, med: number): Rekt => ({
  x: r.x - med,
  y: r.y - med,
  bredde: r.bredde + 2 * med,
  hoyde: r.hoyde + 2 * med,
});

export function union(rekter: readonly Rekt[]): Rekt {
  const x = Math.min(...rekter.map((r) => r.x));
  const y = Math.min(...rekter.map((r) => r.y));
  return {
    x,
    y,
    bredde: Math.max(...rekter.map(hoyre)) - x,
    hoyde: Math.max(...rekter.map(bunn)) - y,
  };
}

/** Overlappet, eller null når de ikke deler noe areal. */
export function snitt(a: Rekt, b: Rekt): Rekt | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const bredde = Math.min(hoyre(a), hoyre(b)) - x;
  const hoyde = Math.min(bunn(a), bunn(b)) - y;
  return bredde > 0 && hoyde > 0 ? { x, y, bredde, hoyde } : null;
}

export const harPunkt = (r: Rekt, p: Punkt): boolean =>
  p.x >= r.x && p.x <= hoyre(r) && p.y >= r.y && p.y <= bunn(r);

export const likeRekter = (a: Rekt, b: Rekt): boolean =>
  a.x === b.x && a.y === b.y && a.bredde === b.bredde && a.hoyde === b.hoyde;

/** Med litt slingringsmonn, fordi kantene kan være regnet ut med desimaltall. */
export const harRekt = (ytre: Rekt, indre: Rekt): boolean => {
  const y = utvid(ytre, 1e-6);
  return harPunkt(y, indre) && harPunkt(y, { x: hoyre(indre), y: bunn(indre) });
};

/** Berører også når den ene er en strek uten bredde eller høyde. */
export const beroerer = (a: Rekt, b: Rekt): boolean =>
  a.x <= hoyre(b) && b.x <= hoyre(a) && a.y <= bunn(b) && b.y <= bunn(a);

/** Minste rektangel rundt punktene. */
export function omsluttende(punkter: readonly Punkt[]): Rekt {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of punkter) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, bredde: x1 - x0, hoyde: y1 - y0 };
}
