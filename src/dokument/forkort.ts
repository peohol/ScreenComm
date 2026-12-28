const MAKS = 40;

/** Begynnelsen av en tekst på én linje, så brukeren kjenner den igjen i en liste eller et navn. */
export function forkort(tekst: string): string {
  const linje = tekst.replace(/\s+/g, ' ').trim();
  return linje.length > MAKS ? `${linje.slice(0, MAKS - 1).trimEnd()}…` : linje;
}
