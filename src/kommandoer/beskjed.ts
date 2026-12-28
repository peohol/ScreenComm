const VARIGHET = 6000;

/**
 * En kort beskjed om noe brukeren nettopp prøvde, for eksempel at innliming fra menyen ble nektet.
 * Den forsvinner av seg selv. Det brukeren må ta stilling til, hører hjemme i `Varsel`.
 */
class Beskjedlager {
  #tekst: string | null = null;
  #slutt: ReturnType<typeof setTimeout> | undefined;
  readonly #lyttere = new Set<() => void>();

  readonly lytt = (lytter: () => void) => {
    this.#lyttere.add(lytter);
    return () => this.#lyttere.delete(lytter);
  };
  readonly hent = () => this.#tekst;

  #sett(tekst: string | null) {
    this.#tekst = tekst;
    for (const lytter of this.#lyttere) lytter();
  }

  vis(tekst: string) {
    clearTimeout(this.#slutt);
    this.#sett(tekst);
    this.#slutt = setTimeout(() => this.#sett(null), VARIGHET);
  }
}

export const beskjed = new Beskjedlager();
