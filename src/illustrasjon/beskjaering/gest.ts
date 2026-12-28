import { harPunkt, mellom } from '../../dokument/rekt';
import type { Illustrasjon, Punkt } from '../../dokument/skjema';
import { erBeskaaret, flyttBeskjaering, medBeskjaering } from '../../geometri/beskjaering';
import { laasKvadrat, laasRetning, pluss } from '../../geometri/laas';
import type { Redaktor } from '../../redigering/redaktor';
import type { Gest } from '../gest';
import type { Haandtak } from '../objekter/regler';
import { draRekt } from '../objekter/rekthaandtak';
import { settBeskjaering, velgKant } from './handlinger';

/** Om et drag herfra flytter utsnittet. Ellers tegner det et nytt. */
export const flytterUtsnittet = (ill: Illustrasjon, p: Punkt): boolean =>
  erBeskaaret(ill) && harPunkt(ill.beskjaering, p);

export function beskjaer(
  redaktor: Redaktor,
  ill: Illustrasjon,
  kant: Haandtak | null,
  start: Punkt,
): Gest {
  const { beskjaering } = ill;
  const lag = (til: Punkt, laast: boolean): Illustrasjon => {
    if (kant) {
      // Pekeren treffer sjelden midt på håndtaket. Avstanden beholdes, så ingenting hopper.
      const punkt = pluss(til, kant.punkt.x - start.x, kant.punkt.y - start.y);
      return medBeskjaering(ill, draRekt(beskjaering, kant.id, punkt, laast));
    }
    if (flytterUtsnittet(ill, start)) {
      const mot = laast ? laasRetning(start, til) : til;
      return flyttBeskjaering(ill, mot.x - start.x, mot.y - start.y);
    }
    return medBeskjaering(ill, mellom(start, laast ? laasKvadrat(start, til) : til));
  };
  return {
    vis: (punkter, laast) => lag(punkter.at(-1) ?? start, laast),
    ferdig: (vist) => redaktor.utfor(settBeskjaering(ill.id, vist, { haandtak: kant?.id ?? null })),
    klikk: () => redaktor.utfor(velgKant(kant?.id ?? null)),
  };
}
