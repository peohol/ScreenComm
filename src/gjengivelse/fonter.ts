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

/** Ligaturer er av overalt, også i dokument.css, slik at skjerm, sideinndeling og PDF blir like. */
export const SKRIFTTREKK = { liga: false, clig: false, calt: false } as const;

/** Fontfilene slik de også bygges inn i PDF. Leses fra appens egne filer. */
export class Fontsett {
  readonly #fonter = new Map<string, Font>();

  constructor(private readonly filer: ReadonlyMap<string, Uint8Array>) {}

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
}
