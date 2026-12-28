import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { snitt } from '../dokument/rekt';
import type { Punkt, Rekt } from '../dokument/skjema';
import { lupeplass } from '../geometri/lupeplass';
import type { Markering } from './objekter/regler';
import { visningsrute } from './Tegning';

/** Forstørrelsen i forhold til det brukeren ser fra før. */
const FORSTORRELSE = 4;
/** Må stemme med .lupe i tegneflate.css. */
const DIAMETER = 152;
/** Luft fra pekeren eller fingeren til kanten av lupen, i skjermpiksler. */
const AVSTAND = { peker: 20, finger: 40 };

/** Flaten lupen skal holde seg innenfor. */
export const SYNSFELT = '[data-synsfelt]';

export interface Sikte {
  /** Punktet som registreres, i kildepiksler. */
  punkt: Punkt;
  /** Det lupen ikke skal dekke, på skjermen. */
  ved: Punkt;
  /** Der draget startet, på skjermen. */
  fra?: Punkt | undefined;
  finger: boolean;
  /** Vises ikke i lupen, fordi den ligger over punktet. */
  dekker?: Pick<Markering, 'id'> | undefined;
}

/** Viser det samme som tegningen, forstørret rundt punktet som registreres. */
export function Lupe({
  sikte,
  skala,
  children,
}: {
  sikte: Sikte;
  /** Skjermpiksler per kildepiksel i tegningen. */
  skala: number;
  children: ReactNode;
}) {
  const flate = useRef<HTMLDivElement>(null);
  const retning = useRef<number | undefined>(undefined);
  const { punkt, ved, fra, finger } = sikte;

  useLayoutEffect(() => {
    const e = flate.current;
    e?.showPopover();
    return () => e?.hidePopover();
  }, []);

  useLayoutEffect(() => {
    const e = flate.current;
    if (!e) return;
    const sted = lupeplass(
      ved,
      synligDel(e.parentElement?.closest(SYNSFELT)),
      DIAMETER / 2,
      finger ? AVSTAND.finger : AVSTAND.peker,
      { fra, finger, forrige: retning.current },
    );
    retning.current = sted.retning;
    const { x, y } = sted.midt;
    e.style.translate = `${Math.round(x - DIAMETER / 2)}px ${Math.round(y - DIAMETER / 2)}px`;
  }, [ved, fra, finger]);

  const bredde = DIAMETER / (skala * FORSTORRELSE);
  const utsnitt: Rekt = {
    x: punkt.x - bredde / 2,
    y: punkt.y - bredde / 2,
    bredde,
    hoyde: bredde,
  };
  return (
    <div ref={flate} className="lupe" popover="manual" aria-hidden="true">
      <svg
        viewBox={visningsrute(utsnitt)}
        aria-hidden="true"
        data-piksler={visPiksler(skala * FORSTORRELSE)}
      >
        {children}
      </svg>
    </div>
  );
}

/** Når pikslene er så store at de synes, skal de være skarpe. */
export const visPiksler = (skala: number): true | undefined => skala >= 3 || undefined;

/** Den delen av flaten som er på skjermen, også med skjermtastaturet oppe. */
function synligDel(flate: Element | null | undefined): Rekt {
  const v = window.visualViewport;
  const skjerm = {
    x: v?.offsetLeft ?? 0,
    y: v?.offsetTop ?? 0,
    bredde: v?.width ?? window.innerWidth,
    hoyde: v?.height ?? window.innerHeight,
  };
  if (!flate) return skjerm;
  const { x, y, width: bredde, height: hoyde } = flate.getBoundingClientRect();
  return snitt(skjerm, { x, y, bredde, hoyde }) ?? skjerm;
}
