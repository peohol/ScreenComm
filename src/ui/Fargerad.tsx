import type { Farge } from '../design/dokumentstil';
import './sprettflate.css';

/** Fargeprøver til en meny eller et egenskapsfelt. `null` er ingen farge. */
export function Fargerad({
  navn,
  farger,
  valgt,
  uten,
  iMeny = false,
  velg,
}: {
  navn: string;
  farger: readonly Farge[];
  /** Verdien som gjelder nå, eller undefined når utvalget har flere. */
  valgt: string | null | undefined;
  /** Navnet på valget som fjerner fargen. Utelates når det alltid må være en farge. */
  uten?: string;
  /** Valgene blir da en del av menyen: piltastene når dem, og menyen lukkes etter valget. */
  iMeny?: boolean;
  velg: (verdi: string | null) => void;
}) {
  const prover = [...(uten ? [{ id: 'uten', navn: uten, verdi: null }] : []), ...farger];
  const lik = (verdi: string | null) => verdi?.toLowerCase() === valgt?.toLowerCase();
  return (
    <fieldset className="fargerad">
      <legend>{navn}</legend>
      {prover.map(({ id, navn, verdi }) => {
        const paa = valgt !== undefined && lik(verdi) && (verdi === null) === (valgt === null);
        return (
          <button
            key={id}
            type="button"
            className="fargeprove"
            aria-label={navn}
            data-tips={navn}
            data-uten={verdi === null || undefined}
            style={{ '--prove': verdi ?? 'transparent' } as React.CSSProperties}
            {...(iMeny
              ? { role: 'menuitemradio', 'aria-checked': paa, tabIndex: -1 }
              : { 'aria-pressed': paa })}
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => velg(verdi)}
          />
        );
      })}
    </fieldset>
  );
}
