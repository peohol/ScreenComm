import * as v from 'valibot';
import { fargeSkjema } from '../dokument/skjema';
import { finnVerktoy, GRUNNUTSEENDE } from './objekter/register';
import type { Utseende } from './objekter/regler';

/** Det brukeren sist valgte, per verktøy. En liten innstilling, ikke en del av dokumentet. */
export interface Tegnevalg {
  sisteVerktoy: string;
  utseende: Readonly<Record<string, Partial<Utseende>>>;
}

const maal = v.pipe(v.number(), v.gtValue(0), v.maxValue(200));
const skjema = v.object({
  sisteVerktoy: v.string(),
  utseende: v.record(
    v.string(),
    v.partial(
      v.object({
        farge: fargeSkjema,
        tykkelse: maal,
        dekkevne: v.pipe(v.number(), v.minValue(0.05), v.maxValue(1)),
        fyll: v.nullable(fargeSkjema),
        ramme: v.boolean(),
        hjorneradius: v.pipe(v.number(), v.minValue(0), v.maxValue(200)),
        spisser: v.picklist(['ingen', 'slutt', 'begge']),
        skriftstorrelse: maal,
        forbindelse: v.boolean(),
      }),
    ),
  ),
});

const NOKKEL = 'screencomm.tegnevalg';

export function lesTegnevalg(standard: Tegnevalg): Tegnevalg {
  try {
    const resultat = v.safeParse(skjema, JSON.parse(localStorage.getItem(NOKKEL) ?? 'null'));
    if (resultat.success && finnVerktoy(resultat.output.sisteVerktoy)) {
      return resultat.output as Tegnevalg;
    }
  } catch {
    // Uten lager, eller med skadet innhold, brukes standardvalgene.
  }
  return standard;
}

export function lagreTegnevalg(valg: Tegnevalg) {
  try {
    localStorage.setItem(NOKKEL, JSON.stringify(valg));
  } catch {
    // Valgene gjelder fortsatt til fanen lukkes.
  }
}

export const utseendeFor = ({ utseende }: Tegnevalg, verktoy: string): Utseende => ({
  ...GRUNNUTSEENDE,
  ...finnVerktoy(verktoy)?.standard,
  ...utseende[verktoy],
});
