import { type ReactNode, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { type Anker, ankerrekt, plasser, type Side, synligFlate, VED_KNAPP } from './plassering';
import './sprettflate.css';

/** Under denne bredden blir flaten et ark nederst på skjermen. Må stemme med sprettflate.css. */
const SOM_ARK = '(max-width: 35rem)';

/** De åpne flatene, innerst sist. Escape lukker én om gangen. */
const apne: object[] = [];

export interface Sprettflateegenskaper {
  /** Flaten legger seg ved ankeret uten å dekke det. Et element kan også lukke flaten igjen. */
  anker: Anker;
  navn: string;
  rolle?: 'dialog' | 'menu';
  /** Hvilke sider av ankeret som prøves, i rekkefølge. */
  sider?: readonly Side[];
  vedLukk: () => void;
}

/**
 * En liten flate over alt annet. Den vises så lenge den er montert, og må stå utenfor
 * redigeringsflaten i treet. Fokus blir i dokumentet til brukeren går inn i flaten, og går
 * tilbake dit det var når den lukkes.
 */
export function Sprettflate({
  anker,
  navn,
  rolle = 'dialog',
  sider = VED_KNAPP,
  vedLukk,
  children,
}: Sprettflateegenskaper & { children: ReactNode }) {
  const flate = useRef<HTMLDivElement>(null);
  const lukk = useEffectEvent(vedLukk);
  const erInni = useEffectEvent(
    (e: Node) => flate.current?.contains(e) || (anker instanceof Element && anker.contains(e)),
  );
  const plasserFlaten = useEffectEvent(() => {
    const e = flate.current;
    if (!e) return;
    const synlig = synligFlate();
    e.style.setProperty('--synlig-hoyde', `${synlig.hoyde}px`);
    const { offsetWidth: bredde, offsetHeight: hoyde } = e;
    const { x, y } = matchMedia(SOM_ARK).matches
      ? { x: synlig.x, y: synlig.y + synlig.hoyde - hoyde }
      : plasser(ankerrekt(anker), { bredde, hoyde }, synlig, sider);
    e.style.translate = `${Math.round(x)}px ${Math.round(y)}px`;
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: ny plass når ankeret flytter seg
  useLayoutEffect(() => plasserFlaten(), [anker]);

  useLayoutEffect(() => {
    const e = flate.current;
    if (!e) return;
    const forrigeFokus = document.activeElement;
    const denne = {};
    apne.push(denne);
    e.showPopover();
    plasserFlaten();

    const slutt = new AbortController();
    const valg = { capture: true, signal: slutt.signal };
    window.addEventListener(
      'pointerdown',
      ({ target }) => {
        if (target instanceof Node && !erInni(target)) lukk();
      },
      valg,
    );
    window.addEventListener(
      'keydown',
      (hendelse) => {
        if (hendelse.key !== 'Escape' || apne.at(-1) !== denne) return;
        hendelse.preventDefault();
        hendelse.stopPropagation();
        lukk();
      },
      valg,
    );
    const vedEndring = () => plasserFlaten();
    window.addEventListener('scroll', vedEndring, valg);
    window.visualViewport?.addEventListener('resize', vedEndring, valg);
    window.visualViewport?.addEventListener('scroll', vedEndring, valg);
    const vakt = new ResizeObserver(vedEndring);
    vakt.observe(e);

    return () => {
      slutt.abort();
      vakt.disconnect();
      apne.splice(apne.indexOf(denne), 1);
      const haddeFokus = e.contains(document.activeElement);
      e.hidePopover();
      if (haddeFokus && forrigeFokus instanceof HTMLElement) {
        forrigeFokus.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <div
      ref={flate}
      className="sprettflate"
      popover="manual"
      {...{ role: rolle, 'aria-label': navn }}
      tabIndex={-1}
    >
      {children}
    </div>
  );
}
