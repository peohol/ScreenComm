import type { Punkt } from '../dokument/skjema';

export const pluss = (p: Punkt, dx: number, dy: number): Punkt => ({ x: p.x + dx, y: p.y + dy });

/** Flytter `til` til nærmeste retning i trinn på 45°, sett fra `fra`. */
export function laasRetning(fra: Punkt, til: Punkt): Punkt {
  const [dx, dy] = [til.x - fra.x, til.y - fra.y];
  const trinn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  // Retningen som -1, 0 eller 1 gir nøyaktig vannrette og loddrette linjer.
  const rx = Math.round(Math.cos((trinn * Math.PI) / 4));
  const ry = Math.round(Math.sin((trinn * Math.PI) / 4));
  const lengde = (dx * rx + dy * ry) / (rx * rx + ry * ry);
  return pluss(fra, rx * lengde, ry * lengde);
}

/** `til`, eller nærmeste retning når den er låst. */
export const siktRetning = (fra: Punkt, til: Punkt, laast: boolean): Punkt =>
  laast ? laasRetning(fra, til) : til;

/** `til`, eller hjørnet som gir et kvadrat når det er låst. */
export const siktKvadrat = (fra: Punkt, til: Punkt, laast: boolean): Punkt =>
  laast ? laasKvadrat(fra, til) : til;

/** Flytter `til` slik at rektangelet fra `fra` blir et kvadrat i samme retning. */
export function laasKvadrat(fra: Punkt, til: Punkt): Punkt {
  const [dx, dy] = [til.x - fra.x, til.y - fra.y];
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return pluss(fra, dx < 0 ? -side : side, dy < 0 ? -side : side);
}
