import type { Kommando } from '../kommandoer/kommando';
import type { Redaktor } from '../redigering/redaktor';
import { Ikon } from './Ikon';

/** En handling fra registeret som ikonknapp. */
export function Kommandoknapp({ kommando, redaktor }: { kommando: Kommando; redaktor: Redaktor }) {
  return (
    <Knapp
      navn={kommando.navn}
      ikon={kommando.ikon}
      paa={kommando.erPaa?.(redaktor.tilstand)}
      av={!redaktor.kan(kommando.utfor)}
      vedKlikk={() => redaktor.utfor(kommando.utfor)}
    />
  );
}

export function Knapp({
  navn,
  ikon,
  paa,
  av,
  vedKlikk,
}: {
  navn: string;
  ikon: string;
  paa?: boolean | undefined;
  av?: boolean;
  vedKlikk: () => void;
}) {
  return (
    <button
      type="button"
      className="knapp"
      aria-label={navn}
      title={navn}
      aria-pressed={paa}
      disabled={av}
      // Beholder markøren og utvalget i dokumentet.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={vedKlikk}
    >
      <Ikon navn={ikon} />
    </button>
  );
}
