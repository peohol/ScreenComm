import type { Punkt, Rekt, Storrelse } from '../dokument/skjema';

export type Side = 'under' | 'over' | 'hoyre' | 'venstre';

/** Det en flate hører til, i skjermpiksler. Et punkt er pekerposisjonen ved høyreklikk. */
export type Anker = Element | Rekt | Punkt;

export const VED_KNAPP: readonly Side[] = ['under', 'over', 'hoyre', 'venstre'];
export const VED_OBJEKT: readonly Side[] = ['hoyre', 'under', 'venstre', 'over'];

export function ankerrekt(anker: Anker): Rekt {
  if ('getBoundingClientRect' in anker) {
    const { x, y, width, height } = anker.getBoundingClientRect();
    return { x, y, bredde: width, hoyde: height };
  }
  return 'bredde' in anker ? anker : { ...anker, bredde: 0, hoyde: 0 };
}

/** Den delen av siden som faktisk synes, også når skjermtastaturet er oppe. */
export function synligFlate(): Rekt {
  const v = window.visualViewport;
  return v
    ? { x: v.offsetLeft, y: v.offsetTop, bredde: v.width, hoyde: v.height }
    : { x: 0, y: 0, bredde: window.innerWidth, hoyde: window.innerHeight };
}

const klem = (verdi: number, min: number, maks: number) => Math.max(min, Math.min(verdi, maks));
const overlapp = (a1: number, a2: number, b1: number, b2: number) =>
  Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));

/**
 * Øvre venstre hjørne til en flate ved siden av ankeret. Prøver sidene i rekkefølge og tar den
 * første med plass. Får den ikke plass noe sted, legges den der den dekker minst av ankeret.
 */
export function plasser(
  anker: Rekt,
  flate: Storrelse,
  synlig: Rekt,
  sider: readonly Side[] = VED_KNAPP,
  avstand = 4,
  kant = 8,
): Punkt {
  const [minX, minY] = [synlig.x + kant, synlig.y + kant];
  const maksX = synlig.x + synlig.bredde - kant - flate.bredde;
  const maksY = synlig.y + synlig.hoyde - kant - flate.hoyde;
  const steder: Record<Side, Punkt> = {
    under: { x: klem(anker.x, minX, maksX), y: anker.y + anker.hoyde + avstand },
    over: { x: klem(anker.x, minX, maksX), y: anker.y - avstand - flate.hoyde },
    hoyre: { x: anker.x + anker.bredde + avstand, y: klem(anker.y, minY, maksY) },
    venstre: { x: anker.x - avstand - flate.bredde, y: klem(anker.y, minY, maksY) },
  };
  const forslag = sider.map((side) => steder[side]);
  const medPlass = forslag.find((p) => p.x >= minX && p.x <= maksX && p.y >= minY && p.y <= maksY);
  if (medPlass) return medPlass;

  const dekker = (p: Punkt) =>
    overlapp(p.x, p.x + flate.bredde, anker.x, anker.x + anker.bredde) *
    overlapp(p.y, p.y + flate.hoyde, anker.y, anker.y + anker.hoyde);
  return forslag
    .map((p) => ({ x: klem(p.x, minX, maksX), y: klem(p.y, minY, maksY) }))
    .reduce((best, p) => (dekker(p) < dekker(best) ? p : best));
}
