import { bunn, hoyre } from '../dokument/rekt';
import type { Punkt, Rekt } from '../dokument/skjema';
import type { Banesteg } from './tegneelement';

/** Avstanden til kontrollpunktene når en kvart sirkel tegnes som én Bézier-kurve. */
const KVARTSIRKEL = 0.5522847498;

export const linjebane = (punkter: readonly Punkt[], lukket = false): Banesteg[] => [
  ...punkter.map((p, i): Banesteg => [i === 0 ? 'M' : 'L', p.x, p.y]),
  ...(lukket ? [['Z'] as const] : []),
];

export function rektbane(r: Rekt, radius = 0): Banesteg[] {
  const rx = Math.min(radius, r.bredde / 2);
  const ry = Math.min(radius, r.hoyde / 2);
  return hjornebane(r, rx, ry);
}

export const ellipsebane = (r: Rekt): Banesteg[] => hjornebane(r, r.bredde / 2, r.hoyde / 2);

function hjornebane(r: Rekt, rx: number, ry: number): Banesteg[] {
  const [v, t, h, b] = [r.x, r.y, hoyre(r), bunn(r)];
  if (rx === 0 || ry === 0) {
    return [['M', v, t], ['L', h, t], ['L', h, b], ['L', v, b], ['Z']];
  }
  const kx = rx * (1 - KVARTSIRKEL);
  const ky = ry * (1 - KVARTSIRKEL);
  return [
    ['M', v + rx, t],
    ['L', h - rx, t],
    ['C', h - kx, t, h, t + ky, h, t + ry],
    ['L', h, b - ry],
    ['C', h, b - ky, h - kx, b, h - rx, b],
    ['L', v + rx, b],
    ['C', v + kx, b, v, b - ky, v, b - ry],
    ['L', v, t + ry],
    ['C', v, t + ky, v + kx, t, v + rx, t],
    ['Z'],
  ];
}

/** Myk kurve gjennom midtpunktene mellom de registrerte punktene. Ett punkt blir en prikk. */
export function frihandsbane(punkter: readonly Punkt[]): Banesteg[] {
  const [forste, ...resten] = punkter;
  if (!forste) return [];
  const siste = resten.at(-1) ?? forste;
  const steg: Banesteg[] = [['M', forste.x, forste.y]];
  let fra = forste;
  for (let i = 0; i < resten.length - 1; i++) {
    const c = resten[i] as Punkt;
    const neste = resten[i + 1] as Punkt;
    const til = { x: (c.x + neste.x) / 2, y: (c.y + neste.y) / 2 };
    // En kvadratisk kurve med kontrollpunkt c, skrevet som kubisk.
    steg.push([
      'C',
      fra.x + ((c.x - fra.x) * 2) / 3,
      fra.y + ((c.y - fra.y) * 2) / 3,
      til.x + ((c.x - til.x) * 2) / 3,
      til.y + ((c.y - til.y) * 2) / 3,
      til.x,
      til.y,
    ]);
    fra = til;
  }
  steg.push(['L', siste.x, siste.y]);
  return steg;
}
