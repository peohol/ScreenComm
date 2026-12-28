import { union, utvid } from '../dokument/rekt';
import type { Illustrasjon, Rekt } from '../dokument/skjema';
import { type Avbildning, plasser } from './avbildning';
import { synligOmfang } from './synlighet';

/** 1 kildepiksel vises som 1 CSS-piksel når det er plass. */
const NATURLIG_SKALA = 72 / 96;
/** Radius på nummermarkøren i punkt på arket når bildet ikke er krympet for utvendige objekter. */
const MARKORRADIUS = 8;

export interface Illustrasjonsplass {
  /** Alt som skal være synlig, i kildepiksler: bildeutsnittet og det som stikker utenfor. */
  ramme: Rekt;
  /** Fra kildepiksler til punkt på arket, med rammens øvre venstre hjørne i origo. */
  tilArk: Avbildning;
  bredde: number;
  hoyde: number;
  /**
   * Kildepiksler per punkt på arket når bildet får hele flaten alene. Nye markeringer måles med
   * denne, så de blir like store selv om bokser og kommentarer gjør at bildet krympes underveis.
   */
  punkt: number;
  /** Radius på nummermarkørene i kildepiksler. */
  markorradius: number;
  /** Største bredde bildet kan ha på arket, i punkt. */
  storsteBredde: number;
}

/** Bildeutsnittet og alt synlig som stikker utenfor det, i kildepiksler. */
export const illustrasjonsramme = (
  { beskjaering, objekter, kommentarer }: Illustrasjon,
  markorradius: number,
): Rekt =>
  union([
    beskjaering,
    ...objekter.map((o) => synligOmfang(o, beskjaering)).filter((r) => r !== null),
    ...kommentarer.map((k) => utvid({ ...k.punkt, bredde: 0, hoyde: 0 }, markorradius)),
  ]);

/**
 * Plassen en illustrasjon tar på arket. Den holdes alltid hel og krympes proporsjonalt når den
 * ikke får plass i `maks`. Kall med resultatet fra `synlighet`, ikke rådokumentet. `flate` er hele
 * flaten på arket når `maks` er det som er ledig av den.
 */
export function illustrasjonsplass(
  synlig: Illustrasjon,
  maks: { bredde: number; hoyde: number },
  flate = maks,
): Illustrasjonsplass {
  const { beskjaering, visningsbredde } = synlig;
  const onsket = visningsbredde === null ? NATURLIG_SKALA : visningsbredde / beskjaering.bredde;
  const skalaI = (plass: { bredde: number; hoyde: number }) =>
    Math.min(onsket, plass.bredde / beskjaering.bredde, plass.hoyde / beskjaering.hoyde);
  const uten = skalaI(maks);
  const markorradius = MARKORRADIUS / uten;

  const ramme = illustrasjonsramme(synlig, markorradius);
  const skala = Math.min(uten, maks.bredde / ramme.bredde, maks.hoyde / ramme.hoyde);
  return {
    ramme,
    tilArk: plasser(ramme, skala),
    bredde: ramme.bredde * skala,
    hoyde: ramme.hoyde * skala,
    punkt: 1 / skalaI(flate),
    markorradius,
    storsteBredde: flate.bredde,
  };
}
