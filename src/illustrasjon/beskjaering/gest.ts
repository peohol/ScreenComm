import { bunn, harPunkt, hoyre, mellom } from '../../dokument/rekt';
import type { Illustrasjon, Punkt } from '../../dokument/skjema';
import { erBeskaaret, flyttBeskjaering, medBeskjaering } from '../../geometri/beskjaering';
import { laasKvadrat, laasRetning, pluss, siktKvadrat } from '../../geometri/laas';
import type { Redaktor } from '../../redigering/redaktor';
import type { Gest } from '../gest';
import type { Haandtak } from '../objekter/regler';
import { draRekt, siktRekt } from '../objekter/rekthaandtak';
import { settBeskjaering, velgKant } from './handlinger';

const naermest = (verdi: number, a: number, b: number) =>
  Math.abs(verdi - a) <= Math.abs(verdi - b) ? a : b;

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
  const flytter = !kant && flytterUtsnittet(ill, start);
  // Pekeren treffer sjelden midt på håndtaket. Avstanden beholdes, så ingenting hopper.
  const treffpunkt = (til: Punkt) =>
    kant ? pluss(til, kant.punkt.x - start.x, kant.punkt.y - start.y) : til;
  const lag = (til: Punkt, laast: boolean): Illustrasjon => {
    if (kant) {
      return medBeskjaering(ill, draRekt(beskjaering, kant.id, treffpunkt(til), laast));
    }
    if (flytter) {
      const mot = laast ? laasRetning(start, til) : til;
      return flyttBeskjaering(ill, mot.x - start.x, mot.y - start.y);
    }
    return medBeskjaering(ill, mellom(start, laast ? laasKvadrat(start, til) : til));
  };
  /** Hjørnet eller kanten slik den blir, på en hel piksel innenfor originalen. */
  const sikt = (til: Punkt, laast: boolean): Punkt => {
    const p = kant
      ? siktRekt(beskjaering, kant.id, treffpunkt(til), laast)
      : siktKvadrat(start, til, laast);
    const { beskjaering: r } = lag(til, laast);
    return {
      x: kant && !kant.id.match(/[vo]/) ? p.x : naermest(p.x, r.x, hoyre(r)),
      y: kant && !kant.id.match(/[ns]/) ? p.y : naermest(p.y, r.y, bunn(r)),
    };
  };
  return {
    sikt: flytter ? undefined : (punkter, laast) => sikt(punkter.at(-1) ?? start, laast),
    vis: (punkter, laast) => lag(punkter.at(-1) ?? start, laast),
    ferdig: (vist) => redaktor.utfor(settBeskjaering(ill.id, vist, { haandtak: kant?.id ?? null })),
    klikk: () => redaktor.utfor(velgKant(kant?.id ?? null)),
  };
}
