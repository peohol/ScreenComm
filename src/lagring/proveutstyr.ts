/** Felles utstyr for testene i denne mappen. */
import { nyIllustrasjon, nyttDokument, tomtAvsnitt } from '../dokument/lag';
import type { Blokk, Dokument } from '../dokument/skjema';
import { type Bildekilde, sha256 } from './bildekilde';

export const MAAL = { bredde: 40, hoyde: 30 };

/** Bildeleseren finnes bare i nettleseren, så her er enhver fil et «bilde» på 40 × 30. */
export async function proveBilde(fil: Blob | string): Promise<Bildekilde> {
  const blob = new Blob([fil]);
  const id = await sha256(new Uint8Array(await blob.arrayBuffer()));
  return { id, type: 'image/png', storrelse: MAAL, blob };
}

export const avsnitt = (tekst: string): Blokk => ({ ...tomtAvsnitt(), innhold: [{ tekst }] });
export const bildeblokk = (bilde: Bildekilde): Blokk => nyIllustrasjon(bilde.id, MAAL);
export const medBlokker = (...blokker: Blokk[]): Dokument => ({ ...nyttDokument(), blokker });
export const kart = (...bilder: Bildekilde[]) => new Map(bilder.map((b) => [b.id, b]));
