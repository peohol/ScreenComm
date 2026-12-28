import { bunn, hoyre, mellom, senter } from '../../dokument/rekt';
import type { Punkt, Rekt } from '../../dokument/skjema';
import type { Haandtak } from './regler';

type Side = -1 | 0 | 1;

/** Himmelretning → hvilken side håndtaket sitter på. */
const PLASS: Record<string, { navn: string; x: Side; y: Side; peker: string }> = {
  nv: { navn: 'Øvre venstre hjørne', x: -1, y: -1, peker: 'nwse-resize' },
  n: { navn: 'Øvre kant', x: 0, y: -1, peker: 'ns-resize' },
  no: { navn: 'Øvre høyre hjørne', x: 1, y: -1, peker: 'nesw-resize' },
  o: { navn: 'Høyre kant', x: 1, y: 0, peker: 'ew-resize' },
  so: { navn: 'Nedre høyre hjørne', x: 1, y: 1, peker: 'nwse-resize' },
  s: { navn: 'Nedre kant', x: 0, y: 1, peker: 'ns-resize' },
  sv: { navn: 'Nedre venstre hjørne', x: -1, y: 1, peker: 'nesw-resize' },
  v: { navn: 'Venstre kant', x: -1, y: 0, peker: 'ew-resize' },
};

export const ALLE_SIDER = Object.keys(PLASS);
export const HJORNER = ['nv', 'no', 'so', 'sv'];

export function rekthaandtak(r: Rekt, sider: readonly string[] = ALLE_SIDER): Haandtak[] {
  const c = senter(r);
  return sider.flatMap((id) => {
    const p = PLASS[id];
    if (!p) return [];
    const punkt = {
      x: p.x === 0 ? c.x : p.x < 0 ? r.x : hoyre(r),
      y: p.y === 0 ? c.y : p.y < 0 ? r.y : bunn(r),
    };
    const art = p.x === 0 || p.y === 0 ? 'kant' : 'hjorne';
    return [{ id, navn: p.navn, punkt, art, peker: p.peker }];
  });
}

/** Hjørnet som står fast når håndtaket dras. */
const fastHjorne = (r: Rekt, p: { x: Side; y: Side }): Punkt => ({
  x: p.x < 0 ? hoyre(r) : r.x,
  y: p.y < 0 ? bunn(r) : r.y,
});

/** Punktet håndtaket havner på. En kant følger bare pekeren på tvers. */
export function siktRekt(r: Rekt, id: string, til: Punkt, laast: boolean): Punkt {
  const p = PLASS[id];
  if (!p || !laast || p.x === 0 || p.y === 0 || r.bredde <= 0 || r.hoyde <= 0) return til;
  const fast = fastHjorne(r, p);
  const [bredde, hoyde] = [til.x - fast.x, til.y - fast.y];
  const skala = Math.max(Math.abs(bredde) / r.bredde, Math.abs(hoyde) / r.hoyde);
  return {
    x: fast.x + (bredde < 0 ? -1 : 1) * r.bredde * skala,
    y: fast.y + (hoyde < 0 ? -1 : 1) * r.hoyde * skala,
  };
}

/**
 * Rektangelet etter at et håndtak er dratt. Motsatt side står fast, og det kan dras forbi den.
 * Med lås beholder hjørnene sideforholdet.
 */
export function draRekt(r: Rekt, id: string, til: Punkt, laast: boolean): Rekt {
  const p = PLASS[id];
  if (!p) return r;
  const fast = fastHjorne(r, p);
  const sikt = siktRekt(r, id, til, laast);
  return mellom(fast, {
    x: p.x === 0 ? hoyre(r) : sikt.x,
    y: p.y === 0 ? bunn(r) : sikt.y,
  });
}

export const flyttRekt = (r: Rekt, dx: number, dy: number): Rekt => ({
  ...r,
  x: r.x + dx,
  y: r.y + dy,
});
