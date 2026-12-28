import type { Illustrasjon, Kommentar } from '../dokument/skjema';
import type { Markering, Nummermarkor } from './objekter/regler';

const husket = new WeakMap<Kommentar, Nummermarkor>();

/** Kommentaren slik verktøyene ser den. Samme kommentar gir alltid samme markering. */
export function somMarkering(kommentar: Kommentar): Nummermarkor {
  let markor = husket.get(kommentar);
  if (!markor) {
    markor = { ...kommentar, type: 'kommentar' };
    husket.set(kommentar, markor);
  }
  return markor;
}

const tilKommentar = ({ type: _, ...kommentar }: Nummermarkor): Kommentar => kommentar;

/** Alt på bildet, bakerst først. Nummermarkørene ligger øverst. */
export const markeringer = ({ objekter, kommentarer }: Illustrasjon): Markering[] => [
  ...objekter,
  ...kommentarer.map(somMarkering),
];

export const finnMarkering = (ill: Illustrasjon, id: string): Markering | undefined =>
  markeringer(ill).find((m) => m.id === id);

/** Øverst på bildet, eller sist i kommentarlisten. */
export const leggTil = (ill: Illustrasjon, ny: Markering): Illustrasjon =>
  ny.type === 'kommentar'
    ? { ...ill, kommentarer: [...ill.kommentarer, tilKommentar(ny)] }
    : { ...ill, objekter: [...ill.objekter, ny] };

const byttUt = <T extends { id: string }>(liste: readonly T[], ny: T): T[] =>
  liste.map((m) => (m.id === ny.id ? ny : m));

/** Med en ny utgave av en markering som finnes fra før. */
export const medObjekt = (ill: Illustrasjon, ny: Markering): Illustrasjon =>
  ny.type === 'kommentar'
    ? { ...ill, kommentarer: byttUt(ill.kommentarer, tilKommentar(ny)) }
    : { ...ill, objekter: byttUt(ill.objekter, ny) };

export const uten = (ill: Illustrasjon, { id }: Pick<Markering, 'id'>): Illustrasjon => ({
  ...ill,
  objekter: ill.objekter.filter((o) => o.id !== id),
  kommentarer: ill.kommentarer.filter((k) => k.id !== id),
});
