import { create, type Font } from 'fontkit';
import type { Skriftfamilie } from '../design/dokumentstil';

export interface Skrift {
  familie: Skriftfamilie;
  vekt: 400 | 500 | 700;
  kursiv: boolean;
  /** I samme enhet som koordinatene teksten tegnes i. */
  storrelse: number;
  /** Andel av skriftstørrelsen. */
  sperring: number;
}

/** [rett, kursiv] for hver vekt. Mangler kursiv, brukes det rette snittet, som på skjermen. */
const SNITT: Record<Skriftfamilie, Record<Skrift['vekt'], readonly [string, string]>> = {
  Literata: {
    400: ['Literata-Regular', 'Literata-Italic'],
    500: ['Literata-Regular', 'Literata-Italic'],
    700: ['Literata-Bold', 'Literata-BoldItalic'],
  },
  'Schibsted Grotesk': {
    400: ['SchibstedGrotesk-Regular', 'SchibstedGrotesk-Italic'],
    500: ['SchibstedGrotesk-Medium', 'SchibstedGrotesk-Italic'],
    700: ['SchibstedGrotesk-Bold', 'SchibstedGrotesk-BoldItalic'],
  },
  'JetBrains Mono': {
    400: ['JetBrainsMono-Regular', 'JetBrainsMono-Regular'],
    500: ['JetBrainsMono-Regular', 'JetBrainsMono-Regular'],
    700: ['JetBrainsMono-Bold', 'JetBrainsMono-Bold'],
  },
};

export const fontnavn = (s: Skrift): string => SNITT[s.familie][s.vekt][s.kursiv ? 1 : 0];

/** Hvor det letes etter tegn skriften mangler, før nettleserens egne skrifter overtar. */
const RESERVER: readonly Skriftfamilie[] = ['Literata', 'JetBrains Mono'];
const familier = (familie: Skriftfamilie) => [familie, ...RESERVER.filter((r) => r !== familie)];

/** Verdien til `font-family`. Må brukes overalt der dokumenttekst vises. */
export const skriftstabel = (familie: Skriftfamilie): string =>
  familier(familie)
    .map((f) => `"${f}"`)
    .join(', ');

/** Skriften i CSS-form, for tegning og måling på et lerret. */
export const skriftCss = (s: Skrift, storrelse: number): string =>
  `${s.kursiv ? 'italic ' : ''}${s.vekt} ${storrelse}px ${skriftstabel(s.familie)}`;

/** Bredden av tekst som ingen av appens skrifter har, som andel av skriftstørrelsen, uten sperring. */
export type Fremmedmaaler = (tekst: string, skrift: Skrift) => number;

/** Uten nettleser finnes ikke skriftene slike tegn hentes fra. */
const helFirkant: Fremmedmaaler = (tekst) => antallGrafemer(tekst);

const grafemer = new Intl.Segmenter('nb', { granularity: 'grapheme' });
export const antallGrafemer = (tekst: string): number => [...grafemer.segment(tekst)].length;

/** Tekst som tegnes med ett og samme snitt. */
export interface Tekstlop {
  tekst: string;
  /** Fontfilen, eller null når tegnene må hentes fra maskinens egne skrifter. */
  snitt: string | null;
}

/** Skrifttegn som ikke skal synes. De har ingen bredde og tas ikke med når teksten tegnes. */
const USYNLIG = /^[\p{Cc}\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]+$/u;
/** Tegn nettleseren alltid henter fra emojiskriften, eller som må settes sammen av flere deler. */
const SAMMENSATT = /[\p{M}\p{Emoji_Presentation}\u200d]/u;
/** Alle fontene har disse, så vanlig tekst slipper unna den grundige gjennomgangen. */
const VANLIG = /^[ -~\u00a0-\u00ac\u00ae-\u00ff–—‘’“”•…]*$/;

/** Ligaturer er av overalt, også i dokument.css, slik at skjerm, sideinndeling og PDF blir like. */
export const SKRIFTTREKK = { liga: false, clig: false, calt: false } as const;

/** Fontfilene slik de også bygges inn i PDF. Leses fra appens egne filer. */
export class Fontsett {
  readonly #fonter = new Map<string, Font>();

  constructor(
    private readonly filer: ReadonlyMap<string, Uint8Array>,
    readonly maalFremmed: Fremmedmaaler = helFirkant,
  ) {}

  bytes(navn: string): Uint8Array {
    const bytes = this.filer.get(navn);
    if (!bytes) throw new Error(`Mangler fontfilen ${navn}`);
    return bytes;
  }

  font(navn: string): Font {
    let font = this.#fonter.get(navn);
    if (!font) {
      font = create(this.bytes(navn)) as Font;
      this.#fonter.set(navn, font);
    }
    return font;
  }

  /**
   * Deler teksten etter hvilken font som har tegnene, slik nettleseren gjør det. Ingen tegn blir
   * borte: det ingen av appens fonter har, kommer som egne løp uten snitt.
   */
  lop(tekst: string, skrift: Skrift): Tekstlop[] {
    const eget = fontnavn(skrift);
    if (VANLIG.test(tekst)) return tekst ? [{ tekst, snitt: eget }] : [];
    const snitt = familier(skrift.familie).map((familie) => fontnavn({ ...skrift, familie }));
    const ut: Tekstlop[] = [];
    for (const { segment } of grafemer.segment(tekst)) {
      const tegn = segment === '\t' ? ' ' : segment.normalize('NFC');
      if (USYNLIG.test(tegn)) continue;
      const har = (navn: string) =>
        [...tegn].every((t) => this.font(navn).hasGlyphForCodePoint(t.codePointAt(0) as number));
      // Nettleseren lager selv mellomrom skriften mangler, og leter ikke i neste skrift.
      const mulige = SAMMENSATT.test(tegn) ? [] : /\s/.test(tegn) ? [eget] : snitt;
      const valgt = mulige.find(har) ?? null;
      const forrige = ut.at(-1);
      if (forrige?.snitt === valgt) forrige.tekst += tegn;
      else ut.push({ tekst: tegn, snitt: valgt });
    }
    return ut;
  }
}
