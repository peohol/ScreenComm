import { type RefObject, useLayoutEffect } from 'react';
import type { Redaktor } from '../redigering/redaktor';

/**
 * Kalles rett før et element fjernes. Har det fokus, går fokus til dokumentet. Ellers havner det
 * på siden, og det neste brukeren skriver, limer inn eller angrer, blir borte.
 */
export function flyttFokus(fra: HTMLElement | null, tilDokumentet: () => void) {
  if (!fra?.contains(document.activeElement)) return;
  queueMicrotask(() => {
    if (document.activeElement === document.body) tilDokumentet();
  });
}

/** Gjør en endring som kan flytte elementet til et annet ark, uten at det flytter seg på skjermen. */
export function medStedIRo(element: HTMLElement | null, endre: () => void) {
  const topp = element?.getBoundingClientRect().top ?? 0;
  endre();
  requestAnimationFrame(() => {
    const flytting = (element?.getBoundingClientRect().top ?? topp) - topp;
    if (Math.abs(flytting) >= 1) element?.closest('.skrivebord')?.scrollBy(0, flytting);
  });
}

/** Tar vare på fokus når elementet forsvinner mens bildet blir stående. */
export function useFokusTilDokumentet(element: RefObject<HTMLElement | null>, redaktor: Redaktor) {
  useLayoutEffect(() => {
    const e = element.current;
    return () => flyttFokus(e, () => redaktor.visning?.focus());
  }, [element, redaktor]);
}

/** Skrivefelt og knapper som håndterer peker og taster selv, også når de ligger oppå bildet. */
export const harEgneHendelser = (mal: EventTarget | null): boolean =>
  mal instanceof Element && !!mal.closest('[data-egne-hendelser]');
