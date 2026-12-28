/**
 * Hva som er igjen av en illustrasjon etter beskjæring og sladding. Dette er eneste kilde til
 * reglene: redigeringen, forhåndsvisningen og alle delingsformater bruker resultatet herfra.
 */
import { beroerer, bunn, harPunkt, harRekt, hoyre, snitt, utvid } from '../dokument/rekt';
import {
  type Blokk,
  GRENSER,
  type Illustrasjon,
  type Objekt,
  type ObjektAv,
  type Punkt,
  type Rekt,
} from '../dokument/skjema';
import { omfang } from './former';

export type Skjultarsak = 'beskaaret' | 'sladdet';

export type Sladd = ObjektAv<'sladd'>;

export interface Synlighet {
  /** Bare det som kan vises, med alle sladdene som gjelder bildet. Arbeidsdokumentet endres ikke. */
  synlig: Illustrasjon;
  /** Id til objekter, pekere og kommentarer som er utelatt helt eller delvis. */
  skjult: ReadonlyMap<string, Skjultarsak>;
}

/** En sladd gjelder alle visninger av samme bildekilde. Derfor samles de for hele dokumentet. */
export function sladderPerBilde(blokker: readonly Blokk[]): ReadonlyMap<string, readonly Sladd[]> {
  const samlet = new Map<string, Sladd[]>();
  for (const blokk of blokker) {
    if (blokk.type !== 'illustrasjon') continue;
    const sladder = blokk.objekter.filter((o) => o.type === 'sladd');
    samlet.set(blokk.bildeId, [...(samlet.get(blokk.bildeId) ?? []), ...sladder]);
  }
  return samlet;
}

const husket = new WeakMap<Illustrasjon, { sladder: readonly Sladd[]; resultat: Synlighet }>();

/**
 * `sladder` er alle sladdene for bildekilden, fra `sladderPerBilde`. Bruk helst
 * `synligeIllustrasjoner`, som henter dem selv. Resultatet huskes, også som samme objekt, så
 * lenge illustrasjonen og sladdene er uendret.
 */
export function synlighet(illustrasjon: Illustrasjon, sladder: readonly Sladd[]): Synlighet {
  const forrige = husket.get(illustrasjon);
  if (
    forrige?.sladder.length === sladder.length &&
    forrige.sladder.every((s, i) => s === sladder[i])
  ) {
    return forrige.resultat;
  }
  const resultat = regnUt(illustrasjon, sladder);
  husket.set(illustrasjon, { sladder, resultat });
  return resultat;
}

function regnUt(illustrasjon: Illustrasjon, alleSladder: readonly Sladd[]): Synlighet {
  const { beskjaering } = illustrasjon;
  const egne = new Set<Objekt>(illustrasjon.objekter);
  const andres = alleSladder.filter((s) => !egne.has(s));
  const sladder = [...illustrasjon.objekter.filter((o) => o.type === 'sladd'), ...andres].map(
    (s) => s.rekt,
  );
  const skjult = new Map<string, Skjultarsak>();

  const objekter = illustrasjon.objekter.flatMap((objekt): Objekt[] => {
    const synlig = etterBeskjaering(objekt, beskjaering, skjult);
    return synlig ? etterSladding(synlig, beskjaering, sladder, skjult) : [];
  });
  const kommentarer = illustrasjon.kommentarer.filter((k) => {
    if (harPunkt(beskjaering, k.punkt)) return true;
    skjult.set(k.id, 'beskaaret');
    return false;
  });
  return { synlig: { ...illustrasjon, objekter: [...objekter, ...andres], kommentarer }, skjult };
}

/** Om noe av objektet vises. En frihåndsstrek kan være delt i biter med egne id-er. */
export const erSynlig = ({ id }: Objekt, { synlig, skjult }: Synlighet): boolean =>
  !skjult.has(id) || synlig.objekter.some((s) => s.id === id || s.id.startsWith(`${id}:`));

/** Om brukeren plasserte objektet helt utenfor det synlige bildet. */
const erUtvendig = (objekt: Exclude<Objekt, { type: 'sladd' }>): boolean =>
  !beroerer(omfang(objekt), objekt.plassertI);

/**
 * Flaten objektet skal klippes mot når det tegnes, eller null når det vises helt. Det klippes
 * bare mot kanter som er beskåret etter at objektet ble plassert. En ramme som går litt utenfor
 * bildekanten, beholder derfor den ytre delen til akkurat den kanten skjæres bort.
 */
export function klippeflate(objekt: Objekt, beskjaering: Rekt): Rekt | null {
  if (objekt.type === 'sladd') return beskjaering;
  if (objekt.type === 'tekstboks' || objekt.type === 'utsnitt' || erUtvendig(objekt)) return null;
  const forrige = objekt.plassertI;
  if (objekt.type === 'linje' && ![objekt.fra, objekt.til].every((p) => harPunkt(forrige, p))) {
    return null;
  }
  const venstre = beskjaering.x > forrige.x ? beskjaering.x : -GRENSER.koordinat;
  const topp = beskjaering.y > forrige.y ? beskjaering.y : -GRENSER.koordinat;
  const h = hoyre(beskjaering) < hoyre(forrige) ? hoyre(beskjaering) : GRENSER.koordinat;
  const b = bunn(beskjaering) < bunn(forrige) ? bunn(beskjaering) : GRENSER.koordinat;
  const flate = { x: venstre, y: topp, bredde: h - venstre, hoyde: b - topp };
  return harRekt(flate, omfang(objekt)) ? null : flate;
}

/** Plassen objektet faktisk får i den ferdige illustrasjonen. */
export const synligOmfang = (objekt: Objekt, beskjaering: Rekt): Rekt | null => {
  const flate = klippeflate(objekt, beskjaering);
  return flate ? snitt(omfang(objekt), flate) : omfang(objekt);
};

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
      if (objekt.pekere.length === 0) break;
      const pekere = objekt.pekere.filter((p) => {
        if (harPunkt(beskjaering, p.maal)) return true;
        skjult.set(p.id, 'beskaaret');
        return false;
      });
      // En boks som bare forklarte bortskårne detaljer, skal ikke bli stående uten mål.
      return pekere.length === 0 ? skjul(objekt.id) : { ...objekt, pekere };
    }
    case 'linje': {
      if (objekt.spisser === 'ingen') break;
      const maal = objekt.spisser === 'slutt' ? [objekt.til] : [objekt.fra, objekt.til];
      return maal.some((p) => harPunkt(beskjaering, p)) ? objekt : skjul(objekt.id);
    }
  }
  return erUtvendig(objekt) || beroerer(omfang(objekt), beskjaering) ? objekt : skjul(objekt.id);
}

/** Fjerner det en sladd treffer. For frihåndsstreker fjernes også det som er skåret bort. */
function etterSladding(
  objekt: Objekt,
  beskjaering: Rekt,
  sladder: readonly Rekt[],
  skjult: Map<string, Skjultarsak>,
): Objekt[] {
  if (objekt.type === 'tekstboks' || objekt.type === 'utsnitt') {
    const flate = objekt.type === 'tekstboks' ? objekt.rekt : objekt.maal;
    if (!sladder.some((s) => snitt(s, flate))) return [objekt];
    skjult.set(objekt.id, 'sladdet');
    return [];
  }
  if (objekt.type !== 'frihand') return [objekt];

  // Koordinatene kan røpe håndskrift. Derfor kuttes selve streken, ikke bare tegningen av den.
  const margin = objekt.tykkelse / 2;
  const flate = klippeflate(objekt, beskjaering);
  const beskaaret = flate
    ? kutt([objekt.punkter], (a, b) => utenfor(dekketDel(a, b, utvid(flate, margin))))
    : [objekt.punkter];
  const sladdet = sladder.reduce(
    (biter, s) => kutt(biter, (a, b) => innenfor(dekketDel(a, b, utvid(s, margin)))),
    beskaaret,
  );
  if (sladdet !== beskaaret) skjult.set(objekt.id, 'sladdet');
  else if (flate) skjult.set(objekt.id, 'beskaaret');
  if (sladdet.length === 1 && sladdet[0] === objekt.punkter) return [objekt];
  return sladdet.map(
    (punkter, i): ObjektAv<'frihand'> => ({
      ...objekt,
      id: `${objekt.id}:${i}`,
      punkter,
    }),
  );
}

/** Andeler av et linjestykke, fra 0 til 1. */
type Andel = [fra: number, til: number];
type Bane = Punkt[];

const innenfor = (del: Andel | null): Andel[] => (del ? [del] : []);
const utenfor = (del: Andel | null): Andel[] =>
  del ? [[0, del[0]] as Andel, [del[1], 1] as Andel].filter(([fra, til]) => til > fra) : [[0, 1]];

/**
 * Fjerner delene av banene som `fjernes` peker ut. Returnerer nøyaktig samme liste når ingenting
 * treffes, slik at en urørt strek beholder identiteten sin.
 */
function kutt(baner: Bane[], fjernes: (fra: Punkt, til: Punkt) => Andel[]): Bane[] {
  let endret = false;
  const resultat = baner.flatMap((bane) => {
    const biter = kuttBane(bane, fjernes);
    if (biter.length !== 1 || biter[0] !== bane) endret = true;
    return biter;
  });
  return endret ? resultat : baner;
}

function kuttBane(bane: Bane, fjernes: (fra: Punkt, til: Punkt) => Andel[]): Bane[] {
  const [forste, ...resten] = bane;
  if (!forste) return [];
  if (resten.length === 0) return fjernes(forste, forste).length > 0 ? [] : [bane];

  const biter: Punkt[][] = [];
  let bit: Punkt[] = [];
  let truffet = false;
  let fra = forste;
  for (const til of resten) {
    const ved = (t: number): Punkt =>
      t === 0
        ? fra
        : t === 1
          ? til
          : { x: fra.x + (til.x - fra.x) * t, y: fra.y + (til.y - fra.y) * t };
    let t = 0;
    for (const [inn, ut] of fjernes(fra, til)) {
      truffet = true;
      if (inn > t) bit.push(...(bit.length === 0 ? [ved(t)] : []), ved(inn));
      if (bit.length > 0) biter.push(bit);
      bit = [];
      t = ut;
    }
    if (t < 1) bit.push(...(bit.length === 0 ? [ved(t)] : []), til);
    fra = til;
  }
  if (bit.length > 0) biter.push(bit);
  return truffet ? biter : [bane];
}

/** Andelen av linjestykket som ligger i rektangelet (Liang–Barsky). */
function dekketDel(fra: Punkt, til: Punkt, r: Rekt): Andel | null {
  let inn = 0;
  let ut = 1;
  for (const [start, retning, min, maks] of [
    [fra.x, til.x - fra.x, r.x, hoyre(r)],
    [fra.y, til.y - fra.y, r.y, bunn(r)],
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
