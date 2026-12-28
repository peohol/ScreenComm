import { type PointerEvent, useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { harEgneHendelser } from './fokus';
import type { Sikte } from './Lupe';

/** Det siste som er kjent om musen, pennen eller fingeren over flaten. */
export interface Peker {
  x: number;
  y: number;
  finger: boolean;
  /** Håndtaket den er over. */
  haandtak: string | null;
}

/**
 * Holder rede på når lupen skal vises, og hvor. `finn` avgjør hva den viser akkurat nå, og får vite
 * om Alt er nede. Uten peker styres den fra tastaturet.
 */
export function useSikte(
  aktiv: boolean,
  finn: (peker: Peker | null, alt: boolean) => Sikte | null,
) {
  const [sikte, settSikte] = useState<Sikte | null>(null);
  const peker = useRef<Peker | null>(null);
  const alt = useRef(false);
  const bilde = useRef(0);

  const oppdater = useEffectEvent(() => {
    const neste = aktiv ? finn(peker.current, alt.current) : null;
    settSikte((for_) => (likt(for_, neste) ? for_ : neste));
  });
  /** Tegnes før neste bilde vises, så lupen ikke henger etter pekeren. */
  const planlegg = useEffectEvent(() => {
    bilde.current ||= requestAnimationFrame(() => {
      bilde.current = 0;
      flushSync(oppdater);
    });
  });

  useEffect(() => {
    if (!aktiv) return;
    const slutt = new AbortController();
    const valg = { capture: true, signal: slutt.signal };
    const settAlt = (nede: boolean) => {
      alt.current = nede;
      planlegg();
    };
    const vedTast = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        // Ellers går fokus til menyen i nettleseren på Windows.
        if (peker.current && !e.ctrlKey) e.preventDefault();
        settAlt(e.type === 'keydown' && !e.ctrlKey);
      } else if (e.type === 'keydown' && (/^(Arrow|Tab)/.test(e.key) || skriver(e))) {
        // Lupen er borte til pekeren flyttes igjen.
        peker.current = null;
        planlegg();
      }
    };
    window.addEventListener('keydown', vedTast, valg);
    window.addEventListener('keyup', vedTast, valg);
    window.addEventListener('blur', () => settAlt(false), { signal: slutt.signal });
    return () => {
      slutt.abort();
      cancelAnimationFrame(bilde.current);
      bilde.current = 0;
      alt.current = false;
    };
  }, [aktiv]);

  return {
    sikte: aktiv ? sikte : null,
    oppdater,
    planlegg,
    /** Pekeren er her nå. */
    folg: ({ clientX: x, clientY: y, pointerType, altKey, target }: PointerEvent) => {
      alt.current = altKey;
      // Et skrivefelt eller en knapp oppå bildet. Der siktes det ikke.
      if (harEgneHendelser(target)) {
        peker.current = null;
        return;
      }
      const haandtak = target instanceof Element ? target.closest('[data-haandtak]') : null;
      peker.current = {
        x,
        y,
        finger: pointerType === 'touch',
        haandtak: haandtak?.getAttribute('data-haandtak') ?? null,
      };
    },
    slipp: () => {
      peker.current = null;
    },
  };
}

const skriver = ({ key, ctrlKey, metaKey, target }: KeyboardEvent) =>
  harEgneHendelser(target) && !ctrlKey && !metaKey && !/^(Shift|Control|Meta)$/.test(key);

const likt = (a: Sikte | null, b: Sikte | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.finger === b.finger &&
    a.skala === b.skala &&
    a.fra === b.fra &&
    a.dekker?.id === b.dekker?.id &&
    a.punkt.x === b.punkt.x &&
    a.punkt.y === b.punkt.y &&
    a.ved.x === b.ved.x &&
    a.ved.y === b.ved.y);
