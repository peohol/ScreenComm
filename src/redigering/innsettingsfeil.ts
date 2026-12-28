export interface Avvist {
  /** Null når bildet ikke kom fra en fil med eget navn. */
  filnavn: string | null;
  grunn: unknown;
}

/** Det som ikke ble satt inn, og hvorfor. Resten av filene er på plass. */
export class Innsettingsfeil extends Error {
  override name = 'Innsettingsfeil';
  constructor(
    readonly avviste: readonly Avvist[],
    /** Hvor mange filer brukeren ville sette inn. */
    readonly antall = avviste.length,
  ) {
    super('Noe ble ikke satt inn');
  }
}

/** Utklippstavlen viser til en illustrasjon som bare finnes der den ble kopiert. */
export class AnnenFane extends Error {
  override name = 'AnnenFane';
  constructor() {
    super('Bildet kan bare limes inn i fanen det ble kopiert fra.');
  }
}
