/** Hvor brukeren var, slik at arbeidet fortsetter samme sted ved retur. */
export interface Posisjon {
  /** Skrivemarkøren, i redigeringens egen telling. */
  markor: number;
  /** Rulling fra toppen av dokumentet, i piksler. */
  rulling: number;
}

export interface Sist {
  id: string;
  posisjon: Posisjon | null;
}

const NOKKEL = 'screencomm.sist';

/** Fanens eget dokument går foran det som sist ble brukt i nettleseren. */
export function lesSist(): Sist | null {
  for (const lager of [() => sessionStorage, () => localStorage]) {
    try {
      const { id, posisjon } = JSON.parse(lager().getItem(NOKKEL) ?? '');
      if (typeof id !== 'string') continue;
      const gyldig = Number.isFinite(posisjon?.markor) && Number.isFinite(posisjon?.rulling);
      return { id, posisjon: gyldig ? posisjon : null };
    } catch {
      // Mangler, er sperret eller er skadet. Da begynner vi bare et annet sted.
    }
  }
  return null;
}

export function skrivSist(sist: Sist): void {
  for (const lager of [() => sessionStorage, () => localStorage]) {
    try {
      lager().setItem(NOKKEL, JSON.stringify(sist));
    } catch {
      // Bare en bekvemmelighet. Selve arbeidet ligger i IndexedDB.
    }
  }
}

let harSpurt = false;

/**
 * Ber nettleseren om ikke å slette dokumentene når maskinen har lite plass. Spørres først når det
 * finnes noe å ta vare på, fordi enkelte nettlesere viser et spørsmål til brukeren.
 */
export async function beOmVarigPlass(): Promise<void> {
  if (harSpurt) return;
  harSpurt = true;
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Støttes ikke. Lagringen virker likevel.
  }
}

/**
 * Får nettleseren til å telle opp brukt plass på nytt. Chromium kan ellers holde fast ved tallet
 * fra før en sletting, og melde at lageret er fullt selv om plassen er frigitt.
 */
export async function tellPlassPaNytt(): Promise<void> {
  try {
    await navigator.storage.estimate();
  } catch {
    // Støttes ikke. Slettingen er gjort uansett.
  }
}
