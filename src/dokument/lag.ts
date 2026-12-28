import {
  type Dokument,
  FORMATVERSJON,
  type Illustrasjon,
  type Storrelse,
  type Tekstblokk,
} from './skjema';

export const nyId = (): string => crypto.randomUUID();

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
