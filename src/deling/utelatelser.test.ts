import { expect, it } from 'vitest';
import type { Blokk } from '../dokument/skjema';
import { testdokument } from '../test/testdokument';
import { utelatelser } from './utelatelser';

const PEK = '#D8127D';

it('forteller hva som fjernes fra hvert bilde, og ingenting om bilder som deles hele', () => {
  // Bilde 2 begynner i (200, 100). Sladden fra bilde 1 slutter i (400, 180) og er derfor også der.
  expect(utelatelser(testdokument.blokker)).toEqual([
    { illustrasjonId: 'ill-1', bildenummer: 1, beskaaret: false, sladder: 1, skjult: [] },
    {
      illustrasjonId: 'ill-2',
      bildenummer: 2,
      beskaaret: true,
      sladder: 1,
      skjult: [
        {
          id: 'k4',
          type: 'kommentar',
          arsak: 'beskaaret',
          tekst: 'Skal ikke deles.',
          delvis: false,
        },
      ],
    },
  ]);
  const uten = testdokument.blokker.map(
    (b): Blokk => (b.type === 'illustrasjon' ? { ...b, objekter: [] } : b),
  );
  expect(utelatelser(uten).map((u) => u.bildenummer)).toEqual([2]);
});

it('skiller mellom det som forsvinner, og en strek som bare er kuttet', () => {
  const [forste] = testdokument.blokker.filter((b) => b.type === 'illustrasjon');
  if (!forste) throw new Error('Mangler bilde');
  const plassertI = forste.beskjaering;
  const [resultat] = utelatelser([
    {
      ...forste,
      objekter: [
        { type: 'sladd', id: 's', rekt: { x: 100, y: 0, bredde: 100, hoyde: 100 } },
        {
          type: 'frihand',
          id: 'strek',
          penn: 'penn',
          plassertI,
          dekkevne: 1,
          farge: PEK,
          tykkelse: 4,
          punkter: [
            { x: 0, y: 50 },
            { x: 300, y: 50 },
          ],
        },
        {
          type: 'utsnitt',
          id: 'utsnitt',
          plassertI,
          dekkevne: 1,
          kilde: { x: 500, y: 500, bredde: 50, hoyde: 50 },
          maal: { x: 150, y: 50, bredde: 200, hoyde: 200 },
          ramme: { farge: PEK, tykkelse: 2 },
          forbindelse: true,
        },
      ],
    },
  ]);
  expect(resultat?.skjult.map((d) => [d.type, d.arsak, d.delvis])).toEqual([
    ['frihand', 'sladdet', true],
    ['utsnitt', 'sladdet', false],
  ]);
});
