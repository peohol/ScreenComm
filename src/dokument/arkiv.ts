import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';

/**
 * Skriver en ZIP mens innholdet hentes. Bare filen som legges til, ligger i minnet, så store
 * dokumenter kan pakkes ett bilde om gangen.
 */
export class Arkiv {
  readonly #deler: Blob[] = [];
  #feil: Error | null = null;
  readonly #zip = new Zip((feil, data) => {
    if (feil) this.#feil = feil;
    else this.#deler.push(new Blob([data as Uint8Array<ArrayBuffer>]));
  });

  leggTilTekst(navn: string, tekst: Uint8Array): void {
    this.#skriv(new ZipDeflate(navn), tekst);
  }

  /** Bilder er komprimert fra før. */
  async leggTilBilde(navn: string, bilde: Blob): Promise<void> {
    this.#skriv(new ZipPassThrough(navn), new Uint8Array(await bilde.arrayBuffer()));
  }

  ferdig(type = 'application/zip'): Blob {
    this.#zip.end();
    if (this.#feil) throw this.#feil;
    return new Blob(this.#deler, { type });
  }

  #skriv(fil: ZipPassThrough | ZipDeflate, data: Uint8Array) {
    this.#zip.add(fil);
    fil.push(data, true);
    if (this.#feil) throw this.#feil;
  }
}
