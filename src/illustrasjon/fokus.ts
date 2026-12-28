import { type RefObject, useLayoutEffect } from 'react';
import type { Redaktor } from '../redigering/redaktor';

/**
 * Når elementet forsvinner mens det har fokus, går fokus til dokumentet. Ellers havner det på
 * siden, og det neste brukeren skriver eller limer inn, blir borte.
 */
export function useFokusTilDokumentet(element: RefObject<HTMLElement | null>, redaktor: Redaktor) {
  useLayoutEffect(() => {
    const e = element.current;
    return () => {
      if (!e?.contains(document.activeElement)) return;
      queueMicrotask(() => {
        if (document.activeElement === document.body) redaktor.visning?.focus();
      });
    };
  }, [element, redaktor]);
}
