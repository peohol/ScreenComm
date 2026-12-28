import type { Dokument } from './skjema';

const LENGST = 60;
const UTEN_TITTEL = 'Uten tittel';

/** Navnet dokumentet vises med: tittelen, ellers den første teksten i det. */
export function visningstittel(dokument: Pick<Dokument, 'tittel' | 'blokker'>): string {
  const tittel = dokument.tittel.trim();
  if (tittel) return tittel;
  for (const blokk of dokument.blokker) {
    if (blokk.type !== 'tekst') continue;
    const linje = blokk.innhold
      .map((bit) => bit.tekst)
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (linje) return linje.length > LENGST ? `${linje.slice(0, LENGST - 1).trimEnd()}…` : linje;
  }
  return UTEN_TITTEL;
}

/**
 * Gyldig filnavn på Windows, macOS og Linux. Norske tegn beholdes. `tillegg` skiller filer fra samme
 * dokument, og blir med også når tittelen må kortes ned.
 */
export function filnavn(tittel: string, endelse: string, tillegg = ''): string {
  const rent = tittel
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}<>:"/\\|?*]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 100)
    .replace(/^[. ]+|[. …]+$/g, '');
  const reservert = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(rent);
  return `${rent && !reservert ? rent : UTEN_TITTEL}${tillegg}.${endelse}`;
}
