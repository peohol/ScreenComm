import type { Rekt } from '../dokument/skjema';
import type { Avbildning } from '../geometri/avbildning';
import type { Skrift } from './fonter';

export type Banesteg =
  | readonly ['M' | 'L', x: number, y: number]
  | readonly ['C', x1: number, y1: number, x2: number, y2: number, x: number, y: number]
  | readonly ['Z'];

/**
 * Det eneste PDF, PNG og SVG på skjermen trenger å kunne tegne. y øker nedover. Tekst er alltid
 * tekst, aldri omriss, slik at den kan markeres og søkes i.
 */
export type Tegneelement =
  | {
      type: 'bane';
      steg: readonly Banesteg[];
      strek: { farge: string; tykkelse: number } | null;
      fyll: string | null;
      dekkevne: number;
    }
  | {
      type: 'tekst';
      x: number;
      /** y-verdien til grunnlinjen. */
      y: number;
      tekst: string;
      skrift: Skrift;
      farge: string;
      dekkevne: number;
    }
  | {
      type: 'bilde';
      bildeId: string;
      /** Utsnittet av kilden, i kildepiksler. Sladder i kilden må være fjernet av den som tegner. */
      kilde: Rekt;
      maal: Rekt;
      dekkevne: number;
    }
  | {
      type: 'gruppe';
      avbildning: Avbildning;
      /** I gruppens egne koordinater. */
      klipp: Rekt | null;
      elementer: readonly Tegneelement[];
    };

export type Bildeelement = Extract<Tegneelement, { type: 'bilde' }>;
