import { strFromU8, strToU8, type Unzipped, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { lagArbeidsfil, lesArbeidsfil } from './arbeidsfil';
import { sha256 } from './bildekilde';
import { avsnitt, bildeblokk, kart, medBlokker, proveBilde } from './proveutstyr';

const a = await proveBilde('bilde a');
const b = await proveBilde('bilde b');
const dokument = {
  ...medBlokker(avsnitt('Blåbær, øvelse og mål'), bildeblokk(a), bildeblokk(b), bildeblokk(a)),
  tittel: 'Prøve',
  revisjon: 7,
};
const fil = await lagArbeidsfil(dokument, async (id) => kart(a, b).get(id));

/** Pakker ut, endrer og pakker sammen igjen, med riktig kontrollsum for dokumentet. */
async function endret(endre: (filer: Unzipped) => void, nySum = true): Promise<Blob> {
  const filer = unzipSync(new Uint8Array(await fil.arrayBuffer()));
  endre(filer);
  if (nySum && filer['dokument.json'] && filer['arbeidsfil.json']) {
    const liste = JSON.parse(strFromU8(filer['arbeidsfil.json']));
    liste.dokument = await sha256(new Uint8Array(filer['dokument.json']));
    filer['arbeidsfil.json'] = strToU8(JSON.stringify(liste));
  }
  return new Blob([new Uint8Array(zipSync(filer))]);
}
const medJson = (navn: string, endring: object) => (filer: Unzipped) => {
  const data = JSON.parse(strFromU8(filer[navn] ?? new Uint8Array()));
  filer[navn] = strToU8(JSON.stringify({ ...data, ...endring }));
};

it('gir samme innhold tilbake som et nytt dokument, med hvert bilde én gang', async () => {
  const lest = await lesArbeidsfil(fil, proveBilde);
  expect(lest.dokument).toEqual({ ...dokument, id: lest.dokument.id, revisjon: 0 });
  expect(lest.dokument.id).not.toBe(dokument.id);
  expect([...lest.bilder.keys()]).toEqual([a.id, b.id]);
  expect(await lest.bilder.get(b.id)?.blob.text()).toBe('bilde b');
});

it('lager ikke en fil som ikke kan åpnes igjen', async () => {
  await expect(lagArbeidsfil(dokument, async () => undefined)).rejects.toThrow('mangler');
  const ugyldig = { ...dokument, tittel: 'x'.repeat(501) };
  await expect(lagArbeidsfil(ugyldig, async (id) => kart(a, b).get(id))).rejects.toThrow();
});

describe('avviser', () => {
  const SKADET = 'skadet';
  const FREMMED = 'ikke en arbeidsfil';
  it.each<[string, () => Promise<Blob> | Blob, string]>([
    ['noe som ikke er en ZIP', () => new Blob(['hei']), FREMMED],
    ['tom fil', () => new Blob([]), FREMMED],
    ['en annen ZIP', () => new Blob([new Uint8Array(zipSync({ a: strToU8('b') }))]), FREMMED],
    ['avkuttet fil', () => fil.slice(0, fil.size - 40), SKADET],
    ['manglende bilde', () => endret((f) => void delete f[`bilder/${a.id}`]), SKADET],
    [
      'byttet bilde',
      () =>
        endret((f) => {
          f[`bilder/${a.id}`] = strToU8('noe annet');
        }),
      SKADET,
    ],
    [
      'endret tekst uten ny kontrollsum',
      () => endret(medJson('dokument.json', { tittel: 'Prove' }), false),
      SKADET,
    ],
    ['ukjent innhold', () => endret(medJson('dokument.json', { skript: 'x' })), SKADET],
    [
      'nyere dokumentformat',
      () => endret(medJson('dokument.json', { format: 2 })),
      'nyere versjon',
    ],
    ['nyere arkiv', () => endret(medJson('arbeidsfil.json', { arkiv: 2 })), 'nyere versjon'],
    [
      'feil bildemål',
      () =>
        endret(
          medJson('dokument.json', {
            blokker: [{ ...bildeblokk(a), kildestorrelse: { bredde: 41, hoyde: 30 } }],
          }),
        ),
      SKADET,
    ],
    [
      'innholdsliste som er for stor utpakket',
      () =>
        endret((f) => {
          f['arbeidsfil.json'] = new Uint8Array(20_000);
        }, false),
      '1 GB',
    ],
  ])('%s', async (_, lag, melding) => {
    await expect(lesArbeidsfil(await lag(), proveBilde)).rejects.toThrow(melding);
  });

  it('enhver enkeltskade i filen', async () => {
    const hel = new Uint8Array(await fil.arrayBuffer());
    const fasit = JSON.stringify((await lesArbeidsfil(fil, proveBilde)).dokument.blokker);
    for (let i = 0; i < hel.length; i += 1) {
      const skadd = hel.slice();
      skadd[i] = (skadd[i] ?? 0) ^ 0x10;
      const lest = await lesArbeidsfil(new Blob([skadd]), proveBilde).catch((feil) => feil);
      // Skader i felter ingen bruker (som tidspunkt), er ufarlige. Innholdet skal være helt likt.
      if (lest instanceof Error) expect(lest.name).toBe('Arbeidsfilfeil');
      else expect(JSON.stringify(lest.dokument.blokker)).toBe(fasit);
    }
  });
});
