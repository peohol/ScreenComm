import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { visSnarvei } from '../kommandoer/snarvei';
import { ankerrekt, plasser, synligFlate } from './plassering';
import './sprettflate.css';

const VENT = 450;

/** Ett verktøytips for hele appen. Vises for elementer med data-tips, ved peker eller fokus. */
export function Verktoytips() {
  const [mal, settMal] = useState<HTMLElement | null>(null);
  const flate = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let ventetid: ReturnType<typeof setTimeout> | undefined;
    let vist: HTMLElement | null = null;
    /** Knappen pekeren er over, også mens tipset venter. */
    let under: HTMLElement | null = null;
    const vis = (e: HTMLElement | null) => {
      clearTimeout(ventetid);
      vist = e;
      under = e;
      settMal(e);
    };
    const finn = (e: EventTarget | null) => {
      const treff = e instanceof Element ? e.closest<HTMLElement>('[data-tips]') : null;
      return treff?.ariaExpanded === 'true' ? null : treff;
    };
    const slutt = new AbortController();
    const valg = { capture: true, signal: slutt.signal };
    window.addEventListener(
      'pointerover',
      ({ target, pointerType }) => {
        const treff = pointerType === 'mouse' ? finn(target) : null;
        if (treff === under) return;
        // Når ett tips allerede vises, kommer det neste uten å vente.
        if (!treff || vist) vis(treff);
        else {
          clearTimeout(ventetid);
          under = treff;
          ventetid = setTimeout(() => vis(treff), VENT);
        }
      },
      valg,
    );
    window.addEventListener(
      'focusin',
      ({ target }) =>
        vis(target instanceof Element && target.matches(':focus-visible') ? finn(target) : null),
      valg,
    );
    for (const type of ['pointerdown', 'keydown', 'wheel', 'blur'] as const) {
      window.addEventListener(type, () => vis(null), { ...valg, passive: true });
    }
    return () => {
      clearTimeout(ventetid);
      slutt.abort();
    };
  }, []);

  useLayoutEffect(() => {
    const e = flate.current;
    if (!e?.isConnected || !mal?.isConnected) return;
    e.showPopover();
    const { offsetWidth: bredde, offsetHeight: hoyde } = e;
    const knapp = ankerrekt(mal);
    // Midtstilt under knappen.
    const midt = { ...knapp, x: knapp.x + (knapp.bredde - bredde) / 2 };
    const { x, y } = plasser(midt, { bredde, hoyde }, synligFlate(), ['under', 'over'], 6, 4);
    e.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
    return () => e.hidePopover();
  }, [mal]);

  const snarvei = mal?.dataset.snarvei;
  // Navnet og snarveien står allerede på knappen for skjermlesere.
  return (
    <div ref={flate} className="verktoytips" popover="manual" aria-hidden="true">
      {mal?.dataset.tips}
      {snarvei && <span className="snarvei">{visSnarvei(snarvei)}</span>}
    </div>
  );
}
