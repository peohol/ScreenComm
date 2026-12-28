import { tekststiler } from '../design/dokumentstil';
import type { ObjektAv } from '../dokument/skjema';
import type { Skrift } from './fonter';
import { brytLinjer, type Linje, type Tekststykke } from './linjer';
import type { Tekstmaaler } from './tekstmaal';

const { familie, vekt, sperring, linjehoyde } = tekststiler.tekstboks;
/** Luft mellom ramme og tekst, som andel av skriftstørrelsen. */
export const TEKSTBOKSLUFT = { x: 0.6, y: 0.4 } as const;

export interface Tekstboksoppsett {
  linjer: Linje<Tekststykke>[];
  skrift: Skrift;
  linjehoyde: number;
  /** Høyden boksen må ha for å romme teksten. */
  hoyde: number;
}

/** Felles for skrivefeltet på skjermen og tegningen i eksportene. */
export function tekstboksoppsett(
  boks: Pick<ObjektAv<'tekstboks'>, 'tekst' | 'skriftstorrelse' | 'rekt'>,
  maaler: Tekstmaaler,
): Tekstboksoppsett {
  const storrelse = boks.skriftstorrelse;
  const skrift: Skrift = { familie, vekt, sperring, kursiv: false, storrelse };
  const bredde = Math.max(storrelse, boks.rekt.bredde - 2 * TEKSTBOKSLUFT.x * storrelse);
  const linjer = brytLinjer([{ tekst: boks.tekst, skrift }], bredde, maaler, storrelse);
  const hoydePerLinje = linjehoyde * storrelse;
  return {
    linjer,
    skrift,
    linjehoyde: hoydePerLinje,
    hoyde: linjer.length * hoydePerLinje + 2 * TEKSTBOKSLUFT.y * storrelse,
  };
}
