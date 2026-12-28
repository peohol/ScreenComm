import * as v from 'valibot';
import { harRekt } from './rekt';
import { type Dokument, dokumentSkjema, FORMATVERSJON } from './skjema';

export type Lesefeil = 'nyere-format' | 'ugyldig';

export class Dokumentfeil extends Error {
  constructor(
    readonly arsak: Lesefeil,
    melding: string,
  ) {
    super(melding);
    this.name = 'Dokumentfeil';
  }
}

/** Eneste inngang for dokumentdata utenfra. Eldre formater oppgraderes her når de finnes. */
export function lesDokument(data: unknown): Dokument {
  const format = (data as { format?: unknown } | null)?.format;
  if (typeof format === 'number' && format > FORMATVERSJON) {
    throw new Dokumentfeil(
      'nyere-format',
      'Dokumentet er laget med en nyere versjon av ScreenComm. Last siden på nytt og prøv igjen.',
    );
  }
  const resultat = v.safeParse(dokumentSkjema, data, { abortEarly: true });
  if (!resultat.success || !erSammenhengende(resultat.output)) {
    throw new Dokumentfeil('ugyldig', 'Dokumentet er skadet eller har ukjent innhold.');
  }
  return resultat.output;
}

/** Det skjemaet ikke kan uttrykke: entydige id-er, og beskjæring innenfor originalbildet. */
function erSammenhengende(dokument: Dokument): boolean {
  const sett = new Set<string>();
  const nye = (id: string) => !sett.has(id) && !!sett.add(id);
  return dokument.blokker.every(
    (b) =>
      b.type !== 'illustrasjon' ||
      (nye(b.id) &&
        harRekt({ x: 0, y: 0, ...b.kildestorrelse }, b.beskjaering) &&
        b.kommentarer.every((k) => nye(k.id)) &&
        b.objekter.every(
          (o) => nye(o.id) && (o.type !== 'tekstboks' || o.pekere.every((p) => nye(p.id))),
        )),
  );
}
