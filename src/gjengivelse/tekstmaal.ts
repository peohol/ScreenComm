import type { Glyph } from 'fontkit';
import { antallGrafemer, type Fontsett, fontnavn, SKRIFTTREKK, type Skrift } from './fonter';

/** Tekst som er plassert på en linje og klar til å tegnes. Mål er i samme enhet som skriften. */
export type Plassertlop = { tekst: string; x: number } & (
  | { snitt: string; glyfer: readonly Plassertglyf[] }
  | { snitt: null; bredde: number }
);

export interface Plassertglyf {
  glyf: Glyph;
  /** Bredden fonten selv oppgir. */
  naturlig: number;
  /** Avstanden til neste glyf, med knipning og sperring. */
  frem: number;
}

/**
 * Måler tekst med fontfilene som PDF-en bygger inn. Resultatet er det samme i alle nettlesere og i
 * tester. Samme ord måles ofte på nytt mens brukeren skriver, så bredder huskes per snitt.
 */
export class Tekstmaaler {
  readonly #bredder = new Map<string, Map<string, number>>();

  constructor(readonly fonter: Fontsett) {}

  bredde(tekst: string, skrift: Skrift): number {
    // Familien er med fordi et tegn som mangler, kan hentes ulike steder.
    const navn = `${skrift.familie}/${fontnavn(skrift)}/${skrift.sperring}`;
    let husket = this.#bredder.get(navn);
    if (!husket) {
      husket = new Map();
      this.#bredder.set(navn, husket);
    }
    let em = husket.get(tekst);
    if (em === undefined) {
      em = this.plasser(tekst, { ...skrift, storrelse: 1 }).bredde;
      if (husket.size > 50_000) husket.clear();
      husket.set(tekst, em);
    }
    return em * skrift.storrelse;
  }

  /** Plasserer hver glyf. Målingen, PDF-en og bildene bygger på dette, så de blir like. */
  plasser(tekst: string, skrift: Skrift): { lop: Plassertlop[]; bredde: number } {
    const { storrelse, sperring } = skrift;
    let x = 0;
    const lop = this.fonter.lop(tekst, skrift).map(({ tekst, snitt }): Plassertlop => {
      const start = x;
      if (snitt === null) {
        const em = this.fonter.maalFremmed(tekst, skrift) + sperring * antallGrafemer(tekst);
        x += em * storrelse;
        return { tekst, x: start, snitt, bredde: em * storrelse };
      }
      const font = this.fonter.font(snitt);
      const { glyphs, positions } = font.layout(tekst, SKRIFTTREKK);
      const glyfer = glyphs.map((glyf, i) => {
        const frem = ((positions[i]?.xAdvance ?? 0) / font.unitsPerEm + sperring) * storrelse;
        x += frem;
        return { glyf, naturlig: (glyf.advanceWidth / font.unitsPerEm) * storrelse, frem };
      });
      return { tekst, x: start, snitt, glyfer };
    });
    return { lop, bredde: x };
  }

  /** Avstanden fra toppen av linjen til grunnlinjen, regnet slik CSS gjør det. */
  grunnlinje(skrift: Skrift, linjehoyde: number): number {
    const font = this.fonter.font(fontnavn(skrift));
    const skala = skrift.storrelse / font.unitsPerEm;
    return (linjehoyde + (font.ascent + font.descent) * skala) / 2;
  }
}
