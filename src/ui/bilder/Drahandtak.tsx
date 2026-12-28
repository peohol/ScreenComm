import { useState } from 'react';
import { createPortal } from 'react-dom';
import './bilder.css';
import { bildehandlinger } from '../../kommandoer/bilde';
import type { Redaktor } from '../../redigering/redaktor';
import { Ikon } from '../Ikon';
import { fraKommando, Meny } from '../Meny';
import { begynnFlytting } from './flyttedrag';

/**
 * Flytter hele illustrasjonen når det dras, og gir de samme valgene i en meny når det trykkes.
 * Ligger i margen, så bildeflaten er fri til å tegne på.
 */
export function Drahandtak({ id, redaktor }: { id: string; redaktor: Redaktor }) {
  const [apen, settApen] = useState<{ anker: HTMLElement; tastatur: boolean } | null>(null);
  const navn = `Flytt bilde ${redaktor.avledet.nummerering.bilder.get(id)}`;
  return (
    <>
      <button
        type="button"
        className="drahandtak"
        data-egne-hendelser=""
        aria-label={navn}
        aria-haspopup="menu"
        aria-expanded={!!apen}
        data-tips="Dra for å flytte, eller trykk for valg"
        // Uten dette mister dokumentet fokus før draget har begynt.
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.button === 0) begynnFlytting(redaktor, id, e.nativeEvent);
        }}
        onClick={({ currentTarget: anker, detail }) => {
          redaktor.velgIllustrasjon(id);
          settApen(apen ? null : { anker, tastatur: detail === 0 });
        }}
      >
        <Ikon navn="dra-handtak" />
      </button>
      {apen &&
        createPortal(
          <Meny
            anker={apen.anker}
            navn={navn}
            fokuser={apen.tastatur}
            grupper={bildehandlinger.map((gruppe) => gruppe.map((k) => fraKommando(k, redaktor)))}
            vedLukk={() => settApen(null)}
          />,
          document.body,
        )}
    </>
  );
}
