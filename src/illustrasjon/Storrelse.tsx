import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';
import { bunn, hoyre } from '../dokument/rekt';
import type { Illustrasjon, Punkt } from '../dokument/skjema';
import type { Illustrasjonsplass } from '../geometri/plass';
import type { Redaktor } from '../redigering/redaktor';
import './storrelse.css';
import { useFokusTilDokumentet } from './fokus';
import { andelAvArket, MINSTE_ANDEL, settStorrelse } from './storrelsevalg';

const HANDLING = 'Endre størrelsen på arket';

/**
 * Håndtaket som endrer hvor stort bildet er på arket. Rammen viser den nye størrelsen, og arket
 * brytes om når det slippes. Originalen og markeringene røres ikke.
 */
export function Storrelseshaandtak({
  data,
  plass,
  redaktor,
  sted,
}: {
  data: Illustrasjon;
  plass: Illustrasjonsplass;
  redaktor: Redaktor;
  /** Plasserer et punkt i kilden på flaten. */
  sted: (p: Punkt) => CSSProperties;
}) {
  const knapp = useRef<HTMLButtonElement>(null);
  useFokusTilDokumentet(knapp, redaktor);
  const drag = useRef<{ x: number; y: number; bredde: number; hoyde: number } | null>(null);
  const [skala, settSkala] = useState<number | null>(null);

  const { beskjaering: b } = data;
  const naa = andelAvArket(b.bredde * plass.tilArk.skala, plass);
  const storst = 1 / naa;
  const ferdig = (andel: number) => redaktor.utfor(settStorrelse(andel));

  const vedNed = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const flate = e.currentTarget.parentElement?.getBoundingClientRect() ?? new DOMRect();
    const perPiksel = flate.width / plass.ramme.bredde;
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      bredde: b.bredde * perPiksel,
      hoyde: b.hoyde * perPiksel,
    };
  };
  const vedFlytt = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const endring = Math.max((e.clientX - d.x) / d.bredde, (e.clientY - d.y) / d.hoyde);
    const krymping = Math.min((e.clientX - d.x) / d.bredde, (e.clientY - d.y) / d.hoyde);
    settSkala(
      Math.max(MINSTE_ANDEL / naa, Math.min(storst, 1 + (endring > 0 ? endring : krymping))),
    );
  };
  const slutt = (fullfor: boolean) => {
    if (fullfor && drag.current && skala !== null) ferdig(naa * skala);
    drag.current = null;
    settSkala(null);
  };
  const vedTast = (e: KeyboardEvent) => {
    const retning = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') {
      slutt(false);
      redaktor.visning?.focus();
    } else if (retning) ferdig(naa + (retning * (e.shiftKey ? 10 : 1)) / 100);
    else return;
    e.preventDefault();
  };

  const prosent = `${Math.round(100 * naa * (skala ?? 1))} %`;
  const hjorne = sted({ x: hoyre(b), y: bunn(b) });
  return (
    <>
      {skala !== null && (
        <div
          className="ny-storrelse"
          style={{
            ...sted(b),
            width: `calc(${hjorne.left} - ${sted(b).left})`,
            height: `calc(${hjorne.top} - ${sted(b).top})`,
            scale: skala,
          }}
        />
      )}
      <button
        ref={knapp}
        type="button"
        className="storrelse"
        data-egne-hendelser=""
        aria-label={`${HANDLING}, nå ${prosent} av bredden`}
        data-tips={HANDLING}
        style={{ left: hjorne.left, '--bunn': hjorne.top } as CSSProperties}
        onPointerDown={vedNed}
        onPointerMove={vedFlytt}
        onPointerUp={() => slutt(true)}
        onPointerCancel={() => slutt(false)}
        // Dokumentet beholder fokus, så piltaster og angring virker videre.
        onMouseDown={(e) => e.preventDefault()}
        onKeyDown={vedTast}
      >
        {skala !== null && <output>{prosent}</output>}
      </button>
    </>
  );
}
