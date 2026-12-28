import type { Punkt, Rekt } from '../dokument/skjema';

const klem = (verdi: number, min: number, maks: number) => Math.max(min, Math.min(verdi, maks));

const SKRAA = Math.SQRT1_2;
/** Retningene lupen kan ligge i, sett fra pekeren. Den foretrukne først. */
const RETNINGER: readonly Punkt[] = [
  { x: SKRAA, y: -SKRAA },
  { x: -SKRAA, y: -SKRAA },
  { x: 0, y: -1 },
  { x: SKRAA, y: SKRAA },
  { x: -SKRAA, y: SKRAA },
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
];

/** Hvor mye bedre et nytt sted må være før lupen flytter seg dit. */
const TREGHET = 0.6;

export interface Lupested {
  /** Midten av lupen. */
  midt: Punkt;
  /** Gis tilbake neste gang, så lupen blir på samme side så lenge det går. */
  retning: number;
}

/**
 * Finner ledig plass til lupen ved siden av det som pekes på, i skjermpiksler. Den ligger helt inne
 * i flaten og på motsatt side av det som tegnes.
 *
 * @param ved Pekeren eller fingeren.
 * @param fra Der draget startet, eller midten av det som endres.
 * @param finger Hånden dekker det som er under fingeren, så lupen legges helst over.
 */
export function lupeplass(
  ved: Punkt,
  flate: Rekt,
  radius: number,
  avstand: number,
  { fra, finger = false, forrige }: { fra?: Punkt; finger?: boolean; forrige?: number } = {},
): Lupested {
  const lengde = fra && Math.hypot(fra.x - ved.x, fra.y - ved.y);
  const mot = fra && lengde ? { x: (fra.x - ved.x) / lengde, y: (fra.y - ved.y) / lengde } : null;
  let best: (Lupested & { poeng: number }) | null = null;
  for (const [retning, r] of RETNINGER.entries()) {
    const oensket = {
      x: ved.x + r.x * (radius + avstand),
      y: ved.y + r.y * (radius + avstand),
    };
    const midt = {
      x: klem(oensket.x, flate.x + radius, flate.x + flate.bredde - radius),
      y: klem(oensket.y, flate.y + radius, flate.y + flate.hoyde - radius),
    };
    // Dyttes den inn fra kanten, kan den komme oppå det som pekes på.
    const dekker = radius + avstand - Math.hypot(midt.x - ved.x, midt.y - ved.y);
    const poeng =
      -20 * Math.max(0, dekker / radius) -
      (mot ? 1.5 * Math.max(0, r.x * mot.x + r.y * mot.y) : 0) -
      (finger ? 3 * Math.max(0, r.y) : 0) -
      retning * 0.05 +
      (retning === forrige ? TREGHET : 0);
    if (!best || poeng > best.poeng) best = { midt, retning, poeng };
  }
  return best ?? { midt: ved, retning: 0 };
}
