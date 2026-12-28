/** Kode som er for stor til å være med fra start. Meldingen er skrevet for brukeren. */
export class Etterlastingsfeil extends Error {
  override name = 'Etterlastingsfeil';

  constructor(
    melding: string,
    /** Nettleseren kan huske at filen manglet. Da hjelper det ikke å prøve igjen på samme side. */
    readonly krever: 'nett' | 'ny lasting',
    valg?: ErrorOptions,
  ) {
    super(melding, valg);
  }
}

/**
 * Henter en del av appen i bakgrunnen etter oppstart, så den er klar når den trengs. Publiseres en
 * ny versjon mens fanen er åpen, finnes ikke de gamle filene lenger. Derfor må henting ved klikk
 * være unntaket, og en feil må forklares.
 */
export function etterlast<T>(hent: () => Promise<T>) {
  let lastet: Promise<T> | undefined;
  const bruk = (): Promise<T> => {
    lastet ??= hent().catch((arsak) => {
      // Neste forsøk skal hente på nytt.
      lastet = undefined;
      throw navigator.onLine
        ? new Etterlastingsfeil(
            'Denne delen av appen kunne ikke hentes. Trolig er det kommet en ny versjon av ScreenComm. Last siden på nytt for å få den. Er noe ikke lagret ennå, spør nettleseren først.',
            'ny lasting',
            { cause: arsak },
          )
        : new Etterlastingsfeil(
            'Denne delen av appen er ikke hentet ennå, og du er uten nett. Prøv igjen når nettet er tilbake.',
            'nett',
            { cause: arsak },
          );
    });
    return lastet;
  };
  return {
    bruk,
    /** Feil her er stille. De vises først hvis delen faktisk trengs. */
    forbered(): void {
      const start = () => void bruk().catch(() => {});
      // Safari mangler requestIdleCallback.
      if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 5_000 });
      else setTimeout(start, 1_500);
    },
  };
}
