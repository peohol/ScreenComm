/**
 * Hva som er igjen av en illustrasjon etter beskjæring og sladding. Dette er eneste kilde til
 * reglene: redigeringen, forhåndsvisningen og alle delingsformater bruker resultatet herfra.
 */
import type { Illustrasjon, Objekt, ObjektAv, Punkt, Rekt } from '../dokument/skjema';
import { omfang } from './former';
import { beroerer, harPunkt, harRekt, snitt, utvid } from './rekt';

export type Skjultarsak = 'beskaaret' | 'sladdet';

export interface Synlighet {
  /** Bare det som kan vises. Arbeidsdokumentet endres ikke. */
  synlig: Illustrasjon;
  /** Id til objekter, pekere og kommentarer som er utelatt helt eller delvis. */
  skjult: ReadonlyMap<string, Skjultarsak>;
}

export function synlighet(illustrasjon: Illustrasjon): Synlighet {
  const { beskjaering } = illustrasjon;
  const sladder = illustrasjon.objekter.filter((o) => o.type === 'sladd').map((o) => o.rekt);
  const skjult = new Map<string, Skjultarsak>();

  const objekter = illustrasjon.objekter.flatMap((objekt): Objekt[] => {
    const synlig = etterBeskjaering(objekt, beskjaering, skjult);
    return synlig ? etterSladding(synlig, sladder, skjult) : [];
  });
  const kommentarer = illustrasjon.kommentarer.filter((k) => {
    if (harPunkt(beskjaering, k.punkt)) return true;
    skjult.set(k.id, 'beskaaret');
    return false;
  });
  return { synlig: { ...illustrasjon, objekter, kommentarer }, skjult };
}

function etterBeskjaering(
  objekt: Objekt,
  beskjaering: Rekt,
  skjult: Map<string, Skjultarsak>,
): Objekt | null {
  const skjul = (id: string) => {
    skjult.set(id, 'beskaaret');
    return null;
  };
  switch (objekt.type) {
    case 'sladd':
      return objekt;
    case 'utsnitt': {
      // Bare den delen av kilden som fortsatt er synlig, på tilsvarende sted i målet.
      const kilde = snitt(objekt.kilde, beskjaering);
      if (!kilde) return skjul(objekt.id);
      const sx = objekt.maal.bredde / objekt.kilde.bredde;
      const sy = objekt.maal.hoyde / objekt.kilde.hoyde;
      const maal = {
        x: objekt.maal.x + (kilde.x - objekt.kilde.x) * sx,
        y: objekt.maal.y + (kilde.y - objekt.kilde.y) * sy,
        bredde: kilde.bredde * sx,
        hoyde: kilde.hoyde * sy,
      };
      return { ...objekt, kilde, maal };
    }
    case 'tekstboks': {
      const pekere = objekt.pekere.filter((p) => {
        if (harPunkt(beskjaering, p.maal)) return true;
        skjult.set(p.id, 'beskaaret');
        return false;
      });
      // En boks som bare forklarte bortskårne detaljer, skal ikke bli stående uten mål.
      const mistetAlleMaal = objekt.pekere.length > 0 && pekere.length === 0;
      const utenfor = objekt.forankring === 'bilde' && !beroerer(objekt.rekt, beskjaering);
      if (mistetAlleMaal || (utenfor && pekere.length === 0)) return skjul(objekt.id);
      return { ...objekt, pekere };
    }
    case 'linje': {
      const maal =
        objekt.spisser === 'ingen'
          ? []
          : objekt.spisser === 'slutt'
            ? [objekt.til]
            : [objekt.fra, objekt.til];
      if (maal.length > 0 && !maal.some((p) => harPunkt(beskjaering, p))) return skjul(objekt.id);
      break;
    }
  }
  return objekt.forankring === 'utvendig' || beroerer(omfang(objekt), beskjaering)
    ? objekt
    : skjul(objekt.id);
}

function etterSladding(
  objekt: Objekt,
  sladder: readonly Rekt[],
  skjult: Map<string, Skjultarsak>,
): Objekt[] {
  if (objekt.type === 'tekstboks' && sladder.some((s) => snitt(s, objekt.rekt))) {
    skjult.set(objekt.id, 'sladdet');
    return [];
  }
  if (objekt.type !== 'frihand') return [objekt];
  const truffet = sladder.filter((s) => beroerer(s, omfang(objekt)));
  if (truffet.length === 0) return [objekt];
  skjult.set(objekt.id, 'sladdet');
  return kuttStrek(objekt, truffet);
}

/** Fjerner delene av en frihåndsstrek som ligger under en sladd, også fra koordinatlisten. */
function kuttStrek(strek: ObjektAv<'frihand'>, sladder: readonly Rekt[]): ObjektAv<'frihand'>[] {
  const forbudt = sladder.map((s) => utvid(s, strek.tykkelse / 2));
  const biter: Punkt[][] = [];
  let bit: Punkt[] = [];
  const avslutt = () => {
    if (bit.length > 0) biter.push(bit);
    bit = [];
  };
  const [forste, ...resten] = strek.punkter;
  if (!forste) return [];
  if (resten.length === 0) return forbudt.some((r) => harPunkt(r, forste)) ? [] : [strek];

  let fra = forste;
  for (const til of resten) {
    const ved = (t: number): Punkt => ({
      x: fra.x + (til.x - fra.x) * t,
      y: fra.y + (til.y - fra.y) * t,
    });
    let t = 0;
    const dekket = forbudt
      .map((r) => dekketDel(fra, til, r))
      .filter((d) => d !== null)
      .sort((a, b) => a[0] - b[0]);
    for (const [inn, ut] of dekket) {
      if (inn > t) bit.push(...(bit.length === 0 ? [ved(t)] : []), ved(inn));
      if (ut > t) {
        avslutt();
        t = ut;
      }
    }
    if (t < 1) bit.push(...(bit.length === 0 ? [ved(t)] : []), til);
    fra = til;
  }
  avslutt();
  return biter.map((punkter, i) => ({ ...strek, id: `${strek.id}:${i}`, punkter }));
}

/** Andelen [inn, ut] av linjestykket som ligger i rektangelet (Liang–Barsky). */
function dekketDel(fra: Punkt, til: Punkt, r: Rekt): [number, number] | null {
  let inn = 0;
  let ut = 1;
  for (const [start, retning, min, maks] of [
    [fra.x, til.x - fra.x, r.x, r.x + r.bredde],
    [fra.y, til.y - fra.y, r.y, r.y + r.hoyde],
  ] as const) {
    if (retning === 0) {
      if (start < min || start > maks) return null;
      continue;
    }
    const a = (min - start) / retning;
    const b = (maks - start) / retning;
    inn = Math.max(inn, Math.min(a, b));
    ut = Math.min(ut, Math.max(a, b));
  }
  return inn < ut ? [inn, ut] : null;
}

/**
 * Om objektet skal klippes mot bildeutsnittet når det tegnes. Tekstbokser, detaljutsnitt og alt
 * brukeren har lagt utenfor bildet, vises alltid helt og får plass i rammen.
 */
export const klippes = (objekt: Objekt): boolean =>
  objekt.type === 'sladd' ||
  (objekt.forankring === 'bilde' && objekt.type !== 'tekstboks' && objekt.type !== 'utsnitt');

/** Verdien `forankring` skal ha når et objekt nettopp er plassert eller flyttet. */
export const forankringFor = (omfanget: Rekt, beskjaering: Rekt) =>
  harRekt(beskjaering, omfanget) ? ('bilde' as const) : ('utvendig' as const);
