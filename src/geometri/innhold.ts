import type { Blokk, Dokument } from '../dokument/skjema';
import { type Synlighet, sladderPerBilde, synlighet } from './synlighet';

/** Hva som vises av hver illustrasjon, etter id. */
export function synligeIllustrasjoner(blokker: readonly Blokk[]): ReadonlyMap<string, Synlighet> {
  const sladder = sladderPerBilde(blokker);
  return new Map(
    blokker.flatMap((b) =>
      b.type === 'illustrasjon' ? [[b.id, synlighet(b, sladder.get(b.bildeId) ?? [])]] : [],
    ),
  );
}

/** Dokumentet med bare det som kan vises: grunnlaget for ombryting og alle former for deling. */
export function synligInnhold<D extends Pick<Dokument, 'blokker'>>(dokument: D): D {
  const sladder = sladderPerBilde(dokument.blokker);
  return {
    ...dokument,
    blokker: dokument.blokker.map((b) =>
      b.type === 'illustrasjon' ? synlighet(b, sladder.get(b.bildeId) ?? []).synlig : b,
    ),
  };
}
