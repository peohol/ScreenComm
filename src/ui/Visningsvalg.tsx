import { useSyncExternalStore } from 'react';
import { erStor } from '../illustrasjon/tilstand';
import { utsyn } from '../illustrasjon/utsyn';
import type { Kommando } from '../kommandoer/kommando';
import { storflatekommandoer } from '../kommandoer/storflate';
import { visning, visningskommandoer } from '../kommandoer/visning';
import type { Redaktor } from '../redigering/redaktor';
import { Kommandoknapp } from './Knapp';
import { fraKommando, Menyknapp } from './Meny';

const { zoomInn, zoomUt, tilpass, enTilEn, ark, skriving } = visningskommandoer;

/** Zoom på arket, eller på bildet når det er åpent i den store flaten. */
export function Visningsvalg({ redaktor }: { redaktor: Redaktor }) {
  return erStor(redaktor.tilstand) ? (
    <Bildevisning redaktor={redaktor} />
  ) : (
    <Arkvisning redaktor={redaktor} />
  );
}

function Bildevisning({ redaktor }: { redaktor: Redaktor }) {
  const { skala } = useSyncExternalStore(utsyn.lytt, utsyn.hent);
  useSyncExternalStore(utsyn.lytt, utsyn.erTilpasset);
  const { zoomInnBilde, zoomUtBilde, tilpassBilde, enTilEnBilde } = storflatekommandoer;
  return (
    <Zoomvalg
      {...{ redaktor, skala }}
      ut={zoomUtBilde}
      inn={zoomInnBilde}
      navn="Bildets visning"
      ikon="tilpass"
      flere={[[tilpassBilde, enTilEnBilde]]}
    />
  );
}

function Arkvisning({ redaktor }: { redaktor: Redaktor }) {
  useSyncExternalStore(visning.lytt, visning.faktisk);
  useSyncExternalStore(visning.lytt, visning.valg);
  const { zoom, modus } = visning.faktisk();
  return (
    <Zoomvalg
      redaktor={redaktor}
      skala={zoom}
      ut={zoomUt}
      inn={zoomInn}
      navn="Visning"
      ikon={modus === 'ark' ? 'arkvisning' : 'skrivevisning'}
      flere={[
        [ark, skriving],
        [tilpass, enTilEn],
      ]}
    />
  );
}

function Zoomvalg({
  redaktor,
  skala,
  ut,
  inn,
  navn,
  ikon,
  flere,
}: {
  redaktor: Redaktor;
  skala: number;
  ut: Kommando;
  inn: Kommando;
  navn: string;
  ikon: string;
  flere: readonly (readonly Kommando[])[];
}) {
  const prosent = `${Math.round(skala * 100)} %`;
  const meny = [...flere, [inn, ut]];
  return (
    <div className="visningsvalg">
      <Kommandoknapp kommando={ut} redaktor={redaktor} />
      <Menyknapp
        navn={`${navn}, ${prosent}`}
        ikon={ikon}
        className="bred"
        grupper={() => meny.map((gruppe) => gruppe.map((k) => fraKommando(k, redaktor)))}
      >
        <span className="prosent">{prosent}</span>
      </Menyknapp>
      <Kommandoknapp kommando={inn} redaktor={redaktor} />
    </div>
  );
}
