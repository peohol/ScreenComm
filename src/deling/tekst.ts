import { listenumre } from '../dokument/nummerering';
import type { Dokument, Illustrasjon, Tekstbit, Tekstblokk } from '../dokument/skjema';

export type Merke = 'fet' | 'kursiv' | 'gjennomstreket' | 'utheving';
const MERKER: readonly Merke[] = ['fet', 'kursiv', 'gjennomstreket', 'utheving'];

/** Det som skiller Markdown fra den rene teksten i en prompt. */
export interface Skrivemaate {
  /** Gjør brukerens tekst trygg, slik at mottakeren ser nøyaktig de samme tegnene. */
  rens(tekst: string, forstPaaLinjen: boolean): string;
  /** Om mottakeren stryker ett mellomrom på hver side i kode, slik Markdown gjør. */
  strykerLuftIKode: boolean;
  /** `fritt` er usant når teksten henger sammen med bokstavene rundt. */
  merk(tekst: string, merke: Merke, fritt: boolean): string;
  overskrift(niva: number, tekst: string): string;
  /** Mellom to linjer i samme avsnitt. */
  linjeskift: string;
}

/**
 * Teksten i leserekkefølge, med overskrifter, lister og kode som i Markdown. Brukerens ord endres
 * aldri. `dokument` skal komme fra `klargjorForDeling`.
 */
export function skrivTekst(
  { tittel, blokker }: Pick<Dokument, 'tittel' | 'blokker'>,
  maate: Skrivemaate,
  { innledning, bilde }: { innledning?: string; bilde: (illustrasjon: Illustrasjon) => string },
): string {
  const deler: string[] = [];
  const navn = paaEnLinje(tittel);
  // Tittelen er ofte den samme som den første overskriften. Da skal den ikke stå to ganger.
  const [forste] = blokker.filter((b) => b.type !== 'tekst' || !erTom(b));
  const egenTittel =
    navn !== '' && !(forste?.type === 'tekst' && paaEnLinje(renTekst(forste)) === navn);
  if (egenTittel) deler.push(maate.overskrift(1, maate.rens(navn, false)));
  if (innledning) deler.push(innledning);

  const numre = listenumre(blokker);
  const liste = new Listeskriver();
  let kode: string[] = [];
  const ut = (del: string) => {
    deler.push(del);
    liste.avslutt();
  };
  const avsluttKode = () => {
    if (kode.some((linje) => linje.trim())) ut(kodeblokk(kode.join('\n')));
    kode = [];
  };
  blokker.forEach((blokk, i) => {
    if (blokk.type === 'tekst' && blokk.stil === 'kode') {
      kode.push(renTekst(blokk));
      return;
    }
    avsluttKode();
    if (blokk.type === 'illustrasjon') ut(bilde(blokk));
    if (blokk.type !== 'tekst') return;
    if (blokk.liste) {
      const punkt = liste.punkt(blokk.liste.niva, numre.get(i), linjer(blokk.innhold, maate));
      if (punkt.fortsetter) deler.push(`${deler.pop()}\n${punkt.tekst}`);
      else deler.push(punkt.tekst);
    } else if (!erTom(blokk)) {
      const niva = NIVA[blokk.stil];
      const tekst = linjer(blokk.innhold, maate);
      if (niva) ut(maate.overskrift(niva + (egenTittel ? 1 : 0), tekst.join(' ')));
      else ut(tekst.join(maate.linjeskift));
    }
  });
  avsluttKode();
  return `${deler.join('\n\n')}\n`;
}

const NIVA = { brodtekst: 0, kode: 0, overskrift1: 1, overskrift2: 2, overskrift3: 3 } as const;

const renTekst = (blokk: Tekstblokk) => blokk.innhold.map((bit) => bit.tekst).join('');
const erTom = (blokk: Tekstblokk) => !renTekst(blokk).trim();
export const paaEnLinje = (tekst: string) => tekst.replace(/\s+/g, ' ').trim();

/** En kommentar uten tekst har likevel et nummer på bildet, som må finnes igjen i teksten. */
export const UTEN_TEKST = '(uten tekst)';

/** Tekst uten formatering, for eksempel en kommentar. */
export const skrivEnkel = (tekst: string, maate: Skrivemaate): string =>
  linjer([{ tekst }], maate).join(maate.linjeskift);

/** Lengre enn alle rekkene av ` i innholdet. */
function gjerde(tekst: string, minst: number): string {
  let g = '`'.repeat(minst);
  while (tekst.includes(g)) g += '`';
  return g;
}

function kodeblokk(tekst: string): string {
  const g = gjerde(tekst, 3);
  return `${g}\n${tekst}\n${g}`;
}

function innskuttKode(tekst: string, { strykerLuftIKode }: Skrivemaate): string {
  const g = gjerde(tekst, 1);
  const strykes = strykerLuftIKode && /^ .*[^ ].* $/.test(tekst);
  const luft = strykes || /^`|`$/.test(tekst) ? ' ' : '';
  return `${g}${luft}${tekst}${luft}${g}`;
}

interface Punkt {
  niva: number;
  innrykk: number;
  nummer: number | undefined;
  merke: string;
}

/** Rykker inn listepunkter under det punktet de hører til. */
class Listeskriver {
  /** De åpne punktene, ytterst først. */
  #apne: Punkt[] = [];

  avslutt() {
    this.#apne = [];
  }

  punkt(niva: number, nummer: number | undefined, linjer: string[]) {
    const fortsetter = this.#apne.length > 0;
    let forrige: Punkt | undefined;
    while ((this.#apne.at(-1)?.niva ?? -1) >= niva) forrige = this.#apne.pop();
    const over = this.#apne.at(-1);
    const innrykk = over ? over.innrykk + over.merke.length : 0;

    // To nummererte lister rett etter hverandre leses som én hvis de ikke skrives ulikt.
    const nyListe =
      forrige?.nummer !== undefined && nummer !== undefined && nummer !== forrige.nummer + 1;
    const parentes = !!forrige && forrige.merke.includes(')') !== nyListe;
    const merke = nummer === undefined ? '- ' : `${nummer}${parentes ? ')' : '.'} `;
    this.#apne.push({ niva, innrykk, nummer, merke });

    const luft = ' '.repeat(innrykk + merke.length);
    const tekst = linjer.map((l, i) => (i === 0 || !l ? l : luft + l)).join('\n');
    return {
      fortsetter: fortsetter && !nyListe,
      tekst: `${' '.repeat(innrykk)}${merke}${tekst}`.trimEnd(),
    };
  }
}

interface Bit {
  tekst: string;
  kode: boolean;
  /** Alltid i samme rekkefølge som MERKER. */
  merker: readonly Merke[];
}

/** Innholdet med formatering, én streng per linje. */
function linjer(innhold: readonly Tekstbit[], maate: Skrivemaate): string[] {
  const linjer: Bit[][] = [[]];
  for (const bit of innhold) {
    const merker = MERKER.filter((m) => bit[m]);
    bit.tekst.split('\n').forEach((tekst, i) => {
      if (i > 0) linjer.push([]);
      const linje = linjer.at(-1) as Bit[];
      const forrige = linje.at(-1);
      // Biter som bare har ulik farge, er like her. To koder rett etter hverandre må være én.
      if (forrige?.kode === !!bit.kode && `${forrige.merker}` === `${merker}`) {
        forrige.tekst += tekst;
      } else if (tekst) linje.push({ tekst, merker, kode: !!bit.kode });
    });
  }
  return linjer.map((biter) => skrivBiter(flyttLuftUt(biter), maate));
}

/** I kode kan mellomrom være en del av strengen brukeren beskriver. */
const erLuft = (bit: Bit) => !bit.kode && !bit.tekst.trim();

/** Mellomrom ytterst i merket tekst, som i «**fet **», hindrer Markdown i å se merkingen. */
function flyttLuftUt(biter: readonly Bit[]): Bit[] {
  const delt = biter.flatMap((bit) => {
    if (bit.kode) return [bit];
    const { tekst } = bit;
    const start = tekst.length - tekst.trimStart().length;
    const slutt = Math.max(start, tekst.trimEnd().length);
    return [tekst.slice(0, start), tekst.slice(start, slutt), tekst.slice(slutt)]
      .filter(Boolean)
      .map((del) => ({ ...bit, tekst: del }));
  });
  return delt.map((bit, i) => {
    if (!erLuft(bit)) return bit;
    const forrige = delt.slice(0, i).findLast((b) => !erLuft(b));
    const neste = delt.slice(i).find((b) => !erLuft(b));
    const merker = MERKER.filter((m) => forrige?.merker.includes(m) && neste?.merker.includes(m));
    return { tekst: bit.tekst, merker, kode: false };
  });
}

/** Om en bit står fritt fra naboen, slik at stjerner mellom dem er gyldig Markdown. */
function erFri(nabo: Bit | undefined, side: 'foran' | 'bak', aktive: readonly Merke[]): boolean {
  const tegn = [...(nabo?.tekst ?? '')].at(side === 'foran' ? -1 : 0);
  if (!nabo || !tegn || (!nabo.kode && !tegn.trim())) return true;
  // Kode begynner og slutter alltid med `.
  return (nabo.kode || /\p{P}/u.test(tegn)) && nabo.merker.every((m) => aktive.includes(m));
}

function skrivBiter(
  biter: readonly Bit[],
  maate: Skrivemaate,
  aktive: readonly Merke[] = [],
  foran?: Bit,
  bak?: Bit,
): string {
  let ut = '';
  for (let i = 0; i < biter.length; ) {
    const bit = biter[i] as Bit;
    const sluttPaa = (m: Merke) => {
      const slutt = biter.findIndex((b, j) => j > i && !b.merker.includes(m));
      return slutt < 0 ? biter.length : slutt;
    };
    // Det som varer lengst, skrives ytterst, så merkene aldri krysser hverandre.
    const [ytterst] = MERKER.filter((m) => bit.merker.includes(m) && !aktive.includes(m)).sort(
      (a, b) => sluttPaa(b) - sluttPaa(a),
    );
    // Et merke kan ikke begynne med mellomrom.
    if (!ytterst || erLuft(bit)) {
      const forst = !ut.trim() && aktive.length === 0;
      ut += bit.kode ? innskuttKode(bit.tekst, maate) : maate.rens(bit.tekst, forst);
      i += 1;
      continue;
    }
    const slutt = sluttPaa(ytterst);
    const forut = biter[i - 1] ?? foran;
    const etter = biter[slutt] ?? bak;
    const inni = biter.slice(i, slutt);
    ut += maate.merk(
      skrivBiter(inni, maate, [...aktive, ytterst], forut, etter),
      ytterst,
      erFri(forut, 'foran', aktive) && erFri(etter, 'bak', aktive),
    );
    i = slutt;
  }
  return ut;
}
