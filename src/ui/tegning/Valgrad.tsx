import type { CSSProperties, ReactNode } from 'react';
import type { Valgmulighet } from './valg';

/** Verdier fra dokumentet er regnet om fra kildepiksler og treffer sjelden helt på desimalen. */
const like = (a: unknown, b: unknown) =>
  typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.02 * (1 + b) : a === b;

/** Ett av flere valg på rad i en meny, vist slik det blir seende ut. */
export function Valgrad<V extends string | number | null>({
  navn,
  valg,
  valgt,
  vis,
  velg,
}: {
  navn: string;
  valg: readonly Valgmulighet<V>[];
  valgt: V | undefined;
  vis: (verdi: V) => ReactNode;
  velg: (verdi: V) => void;
}) {
  return (
    <fieldset className="valgrad">
      <legend>{navn}</legend>
      {valg.map(({ verdi, navn }) => (
        <button
          key={String(verdi)}
          type="button"
          role="menuitemradio"
          aria-checked={like(valgt, verdi)}
          aria-label={navn}
          data-tips={navn}
          tabIndex={-1}
          onClick={() => velg(verdi)}
        >
          {vis(verdi)}
        </button>
      ))}
    </fieldset>
  );
}

export const strekprove = (tykkelse: number) => (
  <span className="strekprove" style={{ '--tykkelse': `${tykkelse}pt` } as CSSProperties} />
);
