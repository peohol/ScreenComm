import {
  type Dokument,
  FORMATVERSJON,
  type Illustrasjon,
  type Storrelse,
  type Tekstblokk,
} from './skjema';

export const nyId = (): string => crypto.randomUUID();

/** Kopi av en illustrasjon, et objekt eller en kommentar der alt har nye id-er. `bildeId` består. */
export function medNyeIder<T>(verdi: T): T {
  if (Array.isArray(verdi)) return verdi.map((v) => medNyeIder(v)) as T;
  if (verdi === null || typeof verdi !== 'object') return verdi;
  return Object.fromEntries(
    Object.entries(verdi).map(([felt, v]) => [felt, felt === 'id' ? nyId() : medNyeIder(v)]),
  ) as T;
}

export function tomtAvsnitt(): Tekstblokk {
  return { type: 'tekst', stil: 'brodtekst', liste: null, innhold: [] };
}

export function nyttDokument(na = new Date()): Dokument {
  const tid = na.toISOString();
  return {
    format: FORMATVERSJON,
    id: nyId(),
    revisjon: 0,
    tittel: '',
    opprettet: tid,
    endret: tid,
    retning: 'staende',
    blokker: [tomtAvsnitt()],
  };
}

export function nyIllustrasjon(bildeId: string, kildestorrelse: Storrelse): Illustrasjon {
  return {
    type: 'illustrasjon',
    id: nyId(),
    bildeId,
    kildestorrelse,
    beskjaering: { x: 0, y: 0, ...kildestorrelse },
    visningsbredde: null,
    objekter: [],
    kommentarer: [],
  };
}
