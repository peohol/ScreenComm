import './bilder.css';
import { bildehandlinger } from '../../kommandoer/bilde';
import type { Redaktor } from '../../redigering/redaktor';
import { Draknapp } from '../Draknapp';
import { Ikon } from '../Ikon';
import { fraKommando } from '../Meny';
import { begynnFlytting } from './flyttedrag';

/** Flytter hele illustrasjonen. Ligger utenfor bildet, som er fritt til å tegne på. */
export function Drahandtak({ id, redaktor }: { id: string; redaktor: Redaktor }) {
  return (
    <Draknapp
      navn={`Flytt bilde ${redaktor.avledet.nummerering.bilder.get(id)}`}
      className="drahandtak"
      begynnDrag={(start) => begynnFlytting(redaktor, id, start)}
      velg={() => redaktor.velgIllustrasjon(id)}
      grupper={() => bildehandlinger.map((g) => g.map((k) => fraKommando(k, redaktor)))}
    >
      <Ikon navn="dra-handtak" />
    </Draknapp>
  );
}
