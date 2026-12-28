import { bunn, harPunkt, hoyre, mellom, utvid } from '../../dokument/rekt';
import type { Illustrasjon, Punkt, Rekt } from '../../dokument/skjema';
import { erBeskaaret, flyttBeskjaering, medBeskjaering } from '../../geometri/beskjaering';
import { laasKvadrat, laasRetning, pluss } from '../../geometri/laas';
import type { Redaktor } from '../../redigering/redaktor';
import type { Gest } from '../gest';
import type { Haandtak } from '../objekter/regler';
import { draRekt, rekthaandtak } from '../objekter/rekthaandtak';
import { settBeskjaering, velgKant } from './handlinger';

/** Et nytt utsnitt må være så mange ganger større enn treffmarginen. Ellers var det et feiltrykk. */
const MINSTE_NYE = 3;

/**
 * Kanten eller hjørnet et trykk gjelder. Hele kanten kan dras, ikke bare håndtakene. `margin` er
 * hvor langt unna det kan trykkes, i kildepiksler.
 */
export function kantVed(r: Rekt, p: Punkt, margin: number): Haandtak | null {
  if (!harPunkt(utvid(r, margin), p)) return null;
  // Et lite utsnitt må fortsatt ha plass i midten til å bli flyttet.
  const side = (verdi: number, fra: number, til: number, navn: [string, string]) => {
    const innenfor = Math.min(margin, (til - fra) / 3);
    return verdi <= fra + innenfor ? navn[0] : verdi >= til - innenfor ? navn[1] : '';
  };
  const id = side(p.y, r.y, bunn(r), ['n', 's']) + side(p.x, r.x, hoyre(r), ['v', 'o']);
  return rekthaandtak(r, [id])[0] ?? null;
}

/** Om et drag herfra flytter utsnittet. Ellers tegner det et nytt. */
export const flytterUtsnittet = (ill: Illustrasjon, p: Punkt): boolean =>
  erBeskaaret(ill) && harPunkt(ill.beskjaering, p);

export function beskjaer(
  redaktor: Redaktor,
  ill: Illustrasjon,
  kant: Haandtak | null,
  start: Punkt,
  margin: number,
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
    const nytt = mellom(start, laast ? laasKvadrat(start, til) : til);
    const stort = Math.min(nytt.bredde, nytt.hoyde) >= MINSTE_NYE * margin;
    return stort ? medBeskjaering(ill, nytt) : ill;
  };
  return {
    vis: (punkter, laast) => lag(punkter.at(-1) ?? start, laast),
    ferdig: (vist) => redaktor.utfor(settBeskjaering(ill.id, vist, { haandtak: kant?.id ?? null })),
    klikk: () => redaktor.utfor(velgKant(kant?.id ?? null)),
  };
}
