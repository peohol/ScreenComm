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

/** Tar vare på fokus når elementet forsvinner mens bildet blir stående. */
export function useFokusTilDokumentet(element: RefObject<HTMLElement | null>, redaktor: Redaktor) {
  useLayoutEffect(() => {
    const e = element.current;
    return () => flyttFokus(e, () => redaktor.visning?.focus());
  }, [element, redaktor]);
}
