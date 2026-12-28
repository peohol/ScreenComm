import type { Redaktor } from '../redigering/redaktor';
import type { Kommando } from './kommando';

/**
 * Handlingene for det brukeren høyreklikker på, i grupper, eller null når målet hører til en annen
 * kilde. Skallet spør kildene i rekkefølge og bruker det første svaret, så den mest bestemte står
 * først. Gjelder handlingene det som er valgt, må kilden velge målet før den svarer.
 */
export type Kontekstkilde = (
  mal: Element,
  redaktor: Redaktor,
) => readonly (readonly Kommando[])[] | null;
