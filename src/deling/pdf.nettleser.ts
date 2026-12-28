import { expect, test } from '@playwright/test';
import { lagTestPdf, lesPdf } from '../test/nettleser';
import { testdokument } from '../test/testdokument';

const MM = 72 / 25.4;

test('PDF-en har riktige ark, søkbar tekst, vektorer og bare tillatt innhold', async ({ page }) => {
  const fil = await lagTestPdf(page, testdokument);
  const [forste, andre, ...flere] = await lesPdf(fil);
  if (!forste || !andre) throw new Error('Mangler ark');
  expect(flere).toEqual([]);

  expect([forste.bredde, forste.hoyde].map((v) => v / MM)).toEqual([
    expect.closeTo(210, 1),
    expect.closeTo(297, 1),
  ]);
  expect([andre.bredde, andre.hoyde].map((v) => v / MM)).toEqual([
    expect.closeTo(297, 1),
    expect.closeTo(210, 1),
  ]);

  expect(forste.tekst).toContain('Blåbær, øvelse og mål');
  expect(forste.tekst).toMatch(/Gjør denne større,\s*og bruk ærlig tekst/);
  const plasser = ['Knappen «Meld på»', 'Gjør denne', 'Flytt feltet hit.', 'Første steg'].map((t) =>
    forste.tekst.indexOf(t),
  );
  expect(plasser).toEqual([...plasser].sort((a, b) => a - b));
  expect(plasser).not.toContain(-1);

  // Pil med spiss, peker med spiss, boks, sladd, utheving og nummermarkører.
  expect(forste.antallBaner).toBeGreaterThanOrEqual(8);

  // Kommentaren som er skåret bort, finnes ikke, og numrene har ingen hull.
  expect(andre.tekst).not.toContain('Skal ikke deles');
  expect(andre.tekst).toContain('Rutenettpunktet fra sak #1.');

  // Punktet (1000, 500) i utsnittet på 1200 × 700 fra (200, 100) ligger 2/3 mot høyre og 4/7 ned.
  const flate = andre.bilder[0]?.flate;
  const tall = andre.stykker.find((s) => s.tekst.trim() === '3');
  if (!flate || !tall) throw new Error('Mangler bildet eller markøren');
  // Sifferet er midtstilt: venstre kant og grunnlinje ligger inntil fire punkt fra sentrum.
  expect(Math.abs(tall.x - (flate.x + (flate.bredde * 2) / 3))).toBeLessThan(4);
  expect(Math.abs(tall.y - (flate.y + (flate.hoyde * 4) / 7))).toBeLessThan(4);
});

test('piksler som er sladdet eller skåret bort, finnes ikke i PDF-en', async ({ page }) => {
  const [forste, andre] = await lesPdf(await lagTestPdf(page, testdokument));
  const piksel = (side: typeof forste, x: number, y: number) => {
    const bilde = side?.bilder[0];
    if (!bilde) throw new Error('Fant ikke bildet');
    const kanaler = bilde.data.length / (bilde.bredde * bilde.hoyde);
    const i = (y * bilde.bredde + x) * kanaler;
    return [...bilde.data.slice(i, i + 3)];
  };
  // Sladden dekker (100, 100)–(400, 180). Ruten utenfor er kolonne 5, rad 1.
  expect(piksel(forste, 100, 100)).toEqual([0, 0, 0]);
  expect(piksel(forste, 399, 179)).toEqual([0, 0, 0]);
  expect(piksel(forste, 550, 150)).toEqual([50, 20, 200]);

  // Utsnittet begynner i (200, 100), og bildefilen inneholder ikke mer enn det.
  expect(andre?.bilder.map((b) => [b.bredde, b.hoyde])).toEqual([[1200, 700]]);
  expect(piksel(andre, 1199, 699)).toEqual([130, 140, 200]);
});
