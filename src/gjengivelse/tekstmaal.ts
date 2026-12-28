import { type Fontsett, fontnavn, SKRIFTTREKK, type Skrift } from './fonter';

/**
 * Måler tekst med fontfilene som PDF-en bygger inn. Resultatet er det samme i alle nettlesere og i
 * tester. Samme ord måles ofte på nytt mens brukeren skriver, så bredder huskes per snitt.
 */
export class Tekstmaaler {
  readonly #bredder = new Map<string, Map<string, number>>();

  constructor(readonly fonter: Fontsett) {}

  bredde(tekst: string, skrift: Skrift): number {
    const navn = fontnavn(skrift);
    let husket = this.#bredder.get(navn);
    if (!husket) {
      husket = new Map();
      this.#bredder.set(navn, husket);
    }
    let em = husket.get(tekst);
    if (em === undefined) {
      const font = this.fonter.font(navn);
      em = font.layout(tekst, SKRIFTTREKK).advanceWidth / font.unitsPerEm;
      if (husket.size > 50_000) husket.clear();
      husket.set(tekst, em);
    }
    const sperring = skrift.sperring === 0 ? 0 : skrift.sperring * [...tekst].length;
    return (em + sperring) * skrift.storrelse;
  }

  /** Avstanden fra toppen av linjen til grunnlinjen, regnet slik CSS gjør det. */
  grunnlinje(skrift: Skrift, linjehoyde: number): number {
    const font = this.fonter.font(fontnavn(skrift));
    const skala = skrift.storrelse / font.unitsPerEm;
    return (linjehoyde + (font.ascent + font.descent) * skala) / 2;
  }
}
