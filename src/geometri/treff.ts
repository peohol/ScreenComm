import { harPunkt, senter, utvid } from '../dokument/rekt';
import type { Punkt, Rekt } from '../dokument/skjema';

/** Korteste avstand fra punktet til linjestykket. */
export function avstandTilLinje(p: Punkt, fra: Punkt, til: Punkt): number {
  const [dx, dy] = [til.x - fra.x, til.y - fra.y];
  const lengde2 = dx * dx + dy * dy;
  const t =
    lengde2 === 0
      ? 0
      : Math.min(1, Math.max(0, ((p.x - fra.x) * dx + (p.y - fra.y) * dy) / lengde2));
  return Math.hypot(p.x - fra.x - t * dx, p.y - fra.y - t * dy);
}

/** Om punktet ligger på omrisset, eller inni når formen er fylt. */
export const trefferRekt = (p: Punkt, r: Rekt, margin: number, fylt: boolean): boolean =>
  harPunkt(utvid(r, margin), p) && (fylt || !harPunkt(utvid(r, -margin), p));

export const trefferEllipse = (p: Punkt, r: Rekt, margin: number, fylt: boolean): boolean =>
  iEllipse(p, utvid(r, margin)) && (fylt || !iEllipse(p, utvid(r, -margin)));

function iEllipse(p: Punkt, r: Rekt): boolean {
  if (r.bredde <= 0 || r.hoyde <= 0) return false;
  const c = senter(r);
  return ((p.x - c.x) / (r.bredde / 2)) ** 2 + ((p.y - c.y) / (r.hoyde / 2)) ** 2 <= 1;
}
