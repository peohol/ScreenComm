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

/** Om målet hører til et bilde, og ikke til kommentarene under det. Menytasten gir hele figuren. */
export const iBildet = (mal: Element): boolean =>
  mal.matches('figure') || mal.closest('.tegneflate') !== null;
