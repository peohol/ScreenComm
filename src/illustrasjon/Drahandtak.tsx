import type { Redaktor } from '../redigering/redaktor';
import { Ikon } from '../ui/Ikon';
import { begynnFlytting } from './flyttedrag';

/** Flytter hele illustrasjonen. Ligger i margen, så bildeflaten er fri til å tegne på. */
export function Drahandtak({
  id,
  nummer,
  redaktor,
}: {
  id: string;
  nummer: number | undefined;
  redaktor: Redaktor;
}) {
  return (
    <button
      type="button"
      className="drahandtak"
      data-egne-hendelser=""
      aria-label={`Flytt bilde ${nummer}`}
      title="Dra for å flytte bildet, eller bruk Alt + pil opp og ned"
      // Uten dette mister dokumentet fokus før draget har begynt.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button === 0) begynnFlytting(redaktor, id, e.nativeEvent);
      }}
      onClick={() => redaktor.velgIllustrasjon(id)}
    >
      <Ikon navn="dra-handtak" />
    </button>
  );
}
