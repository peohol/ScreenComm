import type { ComponentProps, CSSProperties, MouseEvent, ReactNode } from 'react';
import type { Farge } from '../design/dokumentstil';
import { type Kommando, synligSnarvei } from '../kommandoer/kommando';
import { ariaSnarvei } from '../kommandoer/snarvei';
import type { Redaktor } from '../redigering/redaktor';
import { Ikon } from './Ikon';

export interface Knappegenskaper
  extends Omit<ComponentProps<'button'>, 'onClick' | 'disabled' | 'children'> {
  navn: string;
  ikon: string;
  /** Vises i verktøytipset, i samme form som i Kommando. */
  snarvei?: string | undefined;
  paa?: boolean | undefined;
  av?: boolean | undefined;
  /** Fargen verktøyet er stilt inn på, vist i ikonet. */
  pek?: Pick<Farge, 'verdi' | 'lys'> | undefined;
  /** Synlig innhold ved siden av ikonet. Navnet er fortsatt `navn`. */
  children?: ReactNode;
  vedKlikk: (hendelse: MouseEvent<HTMLButtonElement>) => void;
}

/** Ikonknapp. En knapp som er av, kan fortsatt få fokus og forklare hva den heter. */
export function Knapp({
  navn,
  ikon,
  snarvei,
  paa,
  av,
  pek,
  children,
  vedKlikk,
  className = '',
  style,
  ...resten
}: Knappegenskaper) {
  return (
    <button
      {...resten}
      type="button"
      className={`knapp ${pek?.lys ? 'ikon-lys-farge' : ''} ${className}`}
      style={{ ...(pek && ({ '--ikon-pek': pek.verdi } as CSSProperties)), ...style }}
      aria-label={navn}
      aria-pressed={paa}
      aria-disabled={av || undefined}
      aria-keyshortcuts={snarvei && ariaSnarvei(snarvei)}
      data-tips={navn}
      data-snarvei={snarvei}
      // Beholder markøren og utvalget i dokumentet.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => !av && vedKlikk(e)}
    >
      <Ikon navn={ikon} />
      {children}
    </button>
  );
}

/** En handling fra registeret som ikonknapp. */
export function Kommandoknapp({ kommando, redaktor }: { kommando: Kommando; redaktor: Redaktor }) {
  return (
    <Knapp
      navn={kommando.navn}
      ikon={kommando.ikon}
      snarvei={synligSnarvei(kommando)}
      paa={kommando.erPaa?.(redaktor.tilstand)}
      av={!redaktor.kan(kommando.utfor)}
      vedKlikk={() => redaktor.utfor(kommando.utfor)}
    />
  );
}
