import { harPunkt, omsluttende, senter, union, utvid } from '../dokument/rekt';
import type { Objekt, ObjektAv, Punkt, Rekt } from '../dokument/skjema';

type Trekant = [spiss: Punkt, Punkt, Punkt];

const SPISSLENGDE = 4.5;
const SPISSBREDDE = 4;

const flytt = (fra: Punkt, mot: Punkt, avstand: number): Punkt => {
  const lengde = Math.hypot(mot.x - fra.x, mot.y - fra.y);
  const t = lengde === 0 ? 0 : avstand / lengde;
  return { x: fra.x + (mot.x - fra.x) * t, y: fra.y + (mot.y - fra.y) * t };
};

export interface Pilform {
  /** Selve streken, kortet inn slik at den ikke stikker gjennom spissen. */
  fra: Punkt;
  til: Punkt;
  spisser: Trekant[];
}

/** Formen til en linje eller pil. Spissen treffer endepunktet nøyaktig. */
export function pilform(
  fra: Punkt,
  til: Punkt,
  spisser: ObjektAv<'linje'>['spisser'],
  tykkelse: number,
): Pilform {
  const avstand = Math.hypot(til.x - fra.x, til.y - fra.y);
  if (spisser === 'ingen' || avstand === 0) return { fra, til, spisser: [] };
  const plass = spisser === 'begge' ? avstand / 2 : avstand;
  const lengde = Math.min(SPISSLENGDE * tykkelse, plass * 0.8);
  const halvBredde = (lengde / SPISSLENGDE) * (SPISSBREDDE / 2);

  const lagSpiss = (spiss: Punkt, bakover: Punkt): Trekant => {
    const rot = flytt(spiss, bakover, lengde);
    const nx = -(bakover.y - spiss.y) / avstand;
    const ny = (bakover.x - spiss.x) / avstand;
    return [
      spiss,
      { x: rot.x + nx * halvBredde, y: rot.y + ny * halvBredde },
      { x: rot.x - nx * halvBredde, y: rot.y - ny * halvBredde },
    ];
  };

  // Streken går litt inn i spissen, slik at det ikke oppstår en synlig skjøt.
  const innkorting = lengde * 0.8;
  const begge = spisser === 'begge';
  return {
    fra: begge ? flytt(fra, til, innkorting) : fra,
    til: flytt(til, fra, innkorting),
    spisser: begge ? [lagSpiss(til, fra), lagSpiss(fra, til)] : [lagSpiss(til, fra)],
  };
}

/**
 * Der linjen fra boksens sentrum mot målet krysser den faktiske boksranden, også i avrundede
 * hjørner. null når målet ligger i boksen: da skal pekeren skjules.
 */
export function pekerstart(boks: Rekt, hjorneradius: number, maal: Punkt): Punkt | null {
  const c = senter(boks);
  const [hb, hh] = [boks.bredde / 2, boks.hoyde / 2];
  const r = Math.min(hjorneradius, hb, hh);
  const [vx, vy] = [maal.x - c.x, maal.y - c.y];
  if (vx === 0 && vy === 0) return null;

  // Boksen er symmetrisk, så det holder å regne i kvadranten der begge retninger er positive.
  const [ax, ay] = [Math.abs(vx), Math.abs(vy)];
  let t = Math.min(ax > 0 ? hb / ax : Infinity, ay > 0 ? hh / ay : Infinity);
  if (r > 0 && ax * t > hb - r && ay * t > hh - r) {
    // Skjæring mellom t·(ax, ay) og hjørnesirkelen med sentrum (hb − r, hh − r).
    const [sx, sy] = [hb - r, hh - r];
    const a = ax * ax + ay * ay;
    const b = ax * sx + ay * sy;
    t = (b + Math.sqrt(Math.max(0, b * b - a * (sx * sx + sy * sy - r * r)))) / a;
  }
  return t >= 1 ? null : { x: c.x + vx * t, y: c.y + vy * t };
}

/** Plassen objektet tar i kildepiksler, inkludert strekbredde, pilspisser og pekere. */
export function omfang(objekt: Objekt): Rekt {
  switch (objekt.type) {
    case 'frihand':
      return utvid(omsluttende(objekt.punkter), objekt.tykkelse / 2);
    case 'linje':
      return utvid(
        omsluttende([objekt.fra, objekt.til]),
        (objekt.tykkelse * (objekt.spisser === 'ingen' ? 1 : SPISSBREDDE)) / 2,
      );
    case 'rektangel':
    case 'ellipse':
      return utvid(objekt.rekt, objekt.tykkelse / 2);
    case 'utsnitt':
      return utvid(objekt.maal, objekt.ramme.tykkelse / 2);
    case 'sladd':
      return objekt.rekt;
    case 'tekstboks': {
      const boks = utvid(objekt.rekt, (objekt.ramme?.tykkelse ?? 0) / 2);
      const spiss = (objekt.pekerstrek.tykkelse * SPISSBREDDE) / 2;
      const synlige = objekt.pekere.filter((p) => !harPunkt(objekt.rekt, p.maal));
      return union([boks, ...synlige.map((p) => utvid({ ...p.maal, bredde: 0, hoyde: 0 }, spiss))]);
    }
  }
}
