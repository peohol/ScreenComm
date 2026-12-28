import type { Blokk, Illustrasjon } from './skjema';

export interface Nummerering {
  /** Illustrasjonens id → «Bilde N». */
  bilder: ReadonlyMap<string, number>;
  /** Kommentarens id → nummeret i markøren og i listen. Løper gjennom hele dokumentet. */
  kommentarer: ReadonlyMap<string, number>;
}

/**
 * Eneste kilde til synlige numre. Ved deling kalles den på det klargjorte innholdet, slik at
 * bortskårne kommentarer ikke etterlater hull i nummerrekken.
 */
export function nummerer(blokker: readonly Blokk[]): Nummerering {
  const bilder = new Map<string, number>();
  const kommentarer = new Map<string, number>();
  for (const blokk of blokker) {
    if (blokk.type !== 'illustrasjon') continue;
    bilder.set(blokk.id, bilder.size + 1);
    for (const kommentar of blokk.kommentarer) {
      kommentarer.set(kommentar.id, kommentarer.size + 1);
    }
  }
  return { bilder, kommentarer };
}

/**
 * Nummeret til hvert punkt i nummererte lister, etter blokkindeks. Tekst uten liste
 * starter nummereringen på nytt. Skjermbilder og sideskift mellom punktene gjør det ikke.
 */
export function listenumre(blokker: readonly Blokk[]): ReadonlyMap<number, number> {
  const numre = new Map<number, number>();
  let tellere: number[] = [];
  blokker.forEach((blokk, indeks) => {
    if (blokk.type !== 'tekst') return;
    if (!blokk.liste) {
      tellere = [];
      return;
    }
    const { niva, type } = blokk.liste;
    tellere.length = Math.min(tellere.length, niva + 1);
    if (type === 'punkt') {
      tellere.length = Math.min(tellere.length, niva);
      return;
    }
    const nummer = (tellere[niva] ?? 0) + 1;
    tellere[niva] = nummer;
    numre.set(indeks, nummer);
  });
  return numre;
}

export const illustrasjoner = (blokker: readonly Blokk[]): Illustrasjon[] =>
  blokker.filter((b) => b.type === 'illustrasjon');
