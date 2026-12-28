import { useSyncExternalStore } from 'react';
import { visning, visningskommandoer } from '../kommandoer/visning';
import type { Redaktor } from '../redigering/redaktor';
import { Kommandoknapp } from './Knapp';
import { fraKommando, Menyknapp } from './Meny';

const { zoomInn, zoomUt, tilpass, enTilEn, ark, skriving } = visningskommandoer;

/** Zoom, og valget mellom ark og sammenhengende tekst. */
export function Visningsvalg({ redaktor }: { redaktor: Redaktor }) {
  useSyncExternalStore(visning.lytt, visning.faktisk);
  useSyncExternalStore(visning.lytt, visning.valg);
  const { zoom, modus } = visning.faktisk();
  const prosent = `${Math.round(zoom * 100)} %`;
  const meny = [
    [ark, skriving],
    [tilpass, enTilEn],
    [zoomInn, zoomUt],
  ];
  return (
    <div className="visningsvalg">
      <Kommandoknapp kommando={zoomUt} redaktor={redaktor} />
      <Menyknapp
        navn={`Visning, ${prosent}`}
        ikon={modus === 'ark' ? 'arkvisning' : 'skrivevisning'}
        className="bred"
        grupper={() => meny.map((gruppe) => gruppe.map((k) => fraKommando(k, redaktor)))}
      >
        <span className="prosent">{prosent}</span>
      </Menyknapp>
      <Kommandoknapp kommando={zoomInn} redaktor={redaktor} />
    </div>
  );
}
