import { expect, test } from '@playwright/test';
import { nyIllustrasjon } from '../dokument/lag';
import type { Dokument, Objekt } from '../dokument/skjema';
import { lagTestPdf, lesBildeobjekter, lesPdf, lesVisning } from '../test/nettleser';
import { TESTBILDE, testdokument } from '../test/testdokument';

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

/** Samme bilde to ganger, med alt som kan røpe noe: under sladden, utenfor utsnittet og i filen. */
const hemmelig: Dokument = (() => {
  const plassertI = { x: 0, y: 0, ...TESTBILDE.storrelse };
  const felles = { plassertI, dekkevne: 1 };
  const strek = { farge: '#D8127D', tykkelse: 5 };
  const boks = (id: string, x: number, y: number, tekst: string): Objekt => ({
    ...felles,
    type: 'tekstboks',
    id,
    rekt: { x, y, bredde: 200, hoyde: 60 },
    tekst,
    skriftstorrelse: 30,
    tekstfarge: '#12332D',
    bakgrunn: null,
    ramme: null,
    hjorneradius: 0,
    pekerstrek: strek,
    pekere: [],
  });
  const utsnitt: Objekt = {
    ...felles,
    type: 'utsnitt',
    id: 'utsnitt',
    // Halvt over det som sladdes, og halvt over det som er synlig.
    kilde: { x: 500, y: 150, bredde: 400, hoyde: 200 },
    maal: { x: 400, y: 400, bredde: 800, hoyde: 390 },
    ramme: strek,
    forbindelse: true,
  };
  const bilde = {
    ...nyIllustrasjon(TESTBILDE.id, TESTBILDE.storrelse),
    beskjaering: { x: 200, y: 100, bredde: 1200, hoyde: 700 },
  };
  return {
    ...testdokument,
    blokker: [
      { ...bilde, id: 'a', objekter: [utsnitt] },
      {
        ...bilde,
        id: 'b',
        objekter: [
          { type: 'sladd', id: 'sladd', rekt: { x: 300, y: 200, bredde: 400, hoyde: 100 } },
          boks('b1', 350, 210, 'Røpet under'),
          boks('b2', 20, 20, 'Røpet utenfor'),
          boks('b3', 800, 600, 'Synlig boks'),
        ],
        kommentarer: [
          { id: 'k', punkt: { x: 50, y: 850 }, tekst: 'Røpet kommentar', farge: '#D8127D' },
        ],
      },
    ],
  };
})();

test('ingenting som er skjult, finnes noe sted i filen eller i forhåndsvisningen', async ({
  page,
}) => {
  const fil = await lagTestPdf(page, hemmelig, 'hemmelig');
  const bilder = await lesBildeobjekter(fil);
  expect(bilder.map((b) => [b.bredde, b.hoyde])).toEqual([
    [1200, 700],
    [400, 200],
    [1200, 700],
  ]);
  // Bare hvitt, og svart der sladden er. Ingen mellomfarger fra kantene.
  for (const { farger } of bilder) expect([...farger].sort()).toEqual(['#000000', '#ffffff']);

  const tekst = (await lesPdf(fil)).map((s) => s.tekst).join(' ');
  expect(tekst).toContain('Synlig boks');
  expect(tekst).not.toContain('Røpet');
  expect(Buffer.from(fil).includes('HEMMELIG')).toBe(false);

  const vist = await lesVisning(page, hemmelig, 'hemmelig');
  expect(vist).toContain('#000000');
  for (const farge of ['#c0ffee', '#facade']) expect(vist).not.toContain(farge);

  // Prøven ville merket det: uten sladd og beskjæring er begge fargene der.
  const aapent = nyIllustrasjon(TESTBILDE.id, TESTBILDE.storrelse);
  const alt = await lagTestPdf(page, { ...testdokument, blokker: [aapent] }, 'hemmelig');
  const [helt] = await lesBildeobjekter(alt);
  expect([...(helt?.farger ?? [])].sort()).toEqual(['#c0ffee', '#facade', '#ffffff']);
});

for (const [bilde, forklaring] of [
  ['feil maal', 'Bilde 1 har ikke de målene'],
  ['skadet', 'Bilde 1 kunne ikke åpnes'],
] as const) {
  test(`delingen stopper når bildet er: ${bilde}`, async ({ page }) => {
    await expect(lagTestPdf(page, hemmelig, bilde)).rejects.toThrow(forklaring);
  });
}

test('tegn som mangler i fontene, er synlige og søkbare i PDF-en', async ({ page }) => {
  const innhold = 'Ferdig ✅ og\tklar ✓ 👩‍💻 a\u030a';
  const fil = await lagTestPdf(page, {
    ...testdokument,
    blokker: [{ type: 'tekst', stil: 'brodtekst', liste: null, innhold: [{ tekst: innhold }] }],
  });
  const [side] = await lesPdf(fil);
  expect(side?.tekst.replace(/\s+/g, ' ')).toBe('Ferdig ✅ og klar ✓ 👩‍💻 å');
  // Ett lite bilde med gjennomsiktig bakgrunn per tegn.
  const bilder = await lesBildeobjekter(fil);
  expect(bilder).toHaveLength(3);
  for (const b of bilder) expect(b.farger.size).toBeGreaterThan(1);
});
