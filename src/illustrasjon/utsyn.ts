import type { Punkt, Rekt, Storrelse } from '../dokument/skjema';
import { type Avbildning, plasser, zoomRundt } from '../geometri/avbildning';
import { erUtenfor, holdInne, klemZoom, nesteTrinn, tilpasset, vis } from '../geometri/utsyn';

const INGEN: Storrelse = { bredde: 0, hoyde: 0 };
const VISELUFT = 24;

/**
 * Hvor brukeren er i den store redigeringsflaten: zoom og sted. Hører til skjermen og ikke til
 * dokumentet, så ingenting her kan flytte en markering.
 */
class Utsyn {
  #a: Avbildning = plasser({ x: 0, y: 0 }, 1);
  #flate = INGEN;
  #ramme: Rekt = { x: 0, y: 0, bredde: 1, hoyde: 1 };
  /** Hele bildet vises, og følger flaten når den endrer størrelse. */
  #helt = true;
  readonly #lyttere = new Set<() => void>();

  readonly lytt = (lytter: () => void) => {
    this.#lyttere.add(lytter);
    return () => this.#lyttere.delete(lytter);
  };
  readonly hent = () => this.#a;
  readonly erTilpasset = () => this.#helt;

  #sett(a: Avbildning, helt = false) {
    const ny = helt ? a : holdInne(a, this.#ramme, this.#flate);
    this.#helt = helt;
    const { skala, dx, dy } = this.#a;
    if (ny.skala === skala && ny.dx === dx && ny.dy === dy) return;
    this.#a = ny;
    for (const lytter of this.#lyttere) lytter();
  }

  /** Begynner med hele illustrasjonen. */
  apne(ramme: Rekt, flate: Storrelse) {
    this.#ramme = ramme;
    this.#flate = flate;
    this.tilpass();
  }

  /** Rammen vokser når noe legges utenfor bildet. Det brukeren ser, står i ro. */
  settRamme(ramme: Rekt) {
    this.#ramme = ramme;
  }

  /**
   * @param iRo Bildet skal ikke hoppe når skjermtastaturet kommer opp eller kommentarlisten vokser.
   * Blir flaten smalere, er det fordi listen nettopp kom, og da skal hele bildet fortsatt synes.
   */
  settFlate(flate: Storrelse, iRo: boolean) {
    const smalere = flate.bredde !== this.#flate.bredde;
    this.#flate = flate;
    if (this.#helt && (!iRo || smalere)) this.tilpass();
  }

  tilpass() {
    this.#sett(tilpasset(this.#ramme, this.#flate), true);
  }

  /** Uten `rundt` holdes midten av flaten i ro. */
  zoom(skala: number, rundt?: Punkt) {
    const midt = { x: this.#flate.bredde / 2, y: this.#flate.hoyde / 2 };
    this.#sett(zoomRundt(this.#a, rundt ?? midt, klemZoom(skala)));
  }

  trinn(retning: 1 | -1): number | undefined {
    return nesteTrinn(this.#a.skala, retning);
  }

  panorer(dx: number, dy: number) {
    this.#sett({ ...this.#a, dx: this.#a.dx + dx, dy: this.#a.dy + dy });
  }

  /** Viser det som er valgt når det er kommet ut av syne. `alt` krever at hele synes. */
  vis(rekt: Rekt, alt: boolean) {
    if (!alt && !erUtenfor(this.#a, rekt, this.#flate)) return;
    const ny = vis(this.#a, rekt, this.#flate, VISELUFT);
    if (ny.dx !== this.#a.dx || ny.dy !== this.#a.dy) this.#sett(ny);
  }
}

export const utsyn = new Utsyn();
