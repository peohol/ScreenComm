import type { Dokument } from '../dokument/skjema';
import { synlighet } from './synlighet';

/** Dokumentet med bare det som kan vises: grunnlaget for ombryting og alle former for deling. */
export const synligInnhold = <D extends Pick<Dokument, 'blokker'>>(dokument: D): D => ({
  ...dokument,
  blokker: dokument.blokker.map((b) => (b.type === 'illustrasjon' ? synlighet(b).synlig : b)),
});
