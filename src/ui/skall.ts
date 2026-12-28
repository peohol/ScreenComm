import { useEffect, useState } from 'react';
import type { Redaktor } from '../redigering/redaktor';

const SMAL = '(max-width: 40rem)';

/** Om verktøyene ligger nederst. Må stemme med app.css. */
export function useSmalSkjerm(): boolean {
  const [smal, settSmal] = useState(() => matchMedia(SMAL).matches);
  useEffect(() => {
    const regel = matchMedia(SMAL);
    const slutt = new AbortController();
    regel.addEventListener('change', () => settSmal(regel.matches), { signal: slutt.signal });
    return () => slutt.abort();
  }, []);
  return smal;
}

/**
 * Holder skallet innenfor den synlige delen av siden når skjermtastaturet kommer opp, og ruller
 * markøren frem over det.
 */
export function useSynligFlate(redaktor: Redaktor) {
  useEffect(() => {
    const flate = window.visualViewport;
    if (!flate) return;
    const rot = document.documentElement;
    const slutt = new AbortController();
    let bilde = 0;
    let rulling: ReturnType<typeof setTimeout> | undefined;
    let hoyde = flate.height;
    const oppdater = () => {
      bilde = 0;
      // Når siden er forstørret med fingrene, skal skallet stå stille.
      if (Math.abs(flate.scale - 1) > 0.01) return;
      rot.style.setProperty('--skall-topp', `${flate.offsetTop}px`);
      rot.style.setProperty('--skall-hoyde', `${flate.height}px`);
      if (flate.height < hoyde) {
        clearTimeout(rulling);
        rulling = setTimeout(() => {
          const felt = document.activeElement?.closest('.kommentarfelt');
          if (felt) felt.scrollIntoView({ block: 'nearest' });
          else redaktor.visMarkor();
        }, 120);
      }
      hoyde = flate.height;
    };
    const vedEndring = () => {
      bilde ||= requestAnimationFrame(oppdater);
    };
    oppdater();
    flate.addEventListener('resize', vedEndring, { signal: slutt.signal });
    flate.addEventListener('scroll', vedEndring, { signal: slutt.signal });
    return () => {
      slutt.abort();
      cancelAnimationFrame(bilde);
      clearTimeout(rulling);
      rot.style.removeProperty('--skall-topp');
      rot.style.removeProperty('--skall-hoyde');
    };
  }, [redaktor]);
}
