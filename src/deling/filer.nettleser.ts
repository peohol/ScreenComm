import { expect, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import type { Dokument } from '../dokument/skjema';
import { lagTestfiler, lesPng } from '../test/nettleser';
import { hemmelig, testdokument } from '../test/testdokument';

const SVART = '#000000';

test('PNG-en har hele bildet i egen oppløsning, med bokser utenfor og kommentarene under', async ({
  page,
}) => {
  const { png } = await lagTestfiler(page, testdokument);
  expect(png.map((f) => f.navn)).toEqual([
    'Tilbakemelding på påmeldingen – bilde 1.png',
    'Tilbakemelding på påmeldingen – bilde 2.png',
  ]);
  const [forste, andre] = png.map((f) => lesPng(f.bytes));
  if (!forste || !andre) throw new Error('Mangler bilder');

  // Bildet er 1600 bredt, og boksen med ramme slutter i 1650 + 420 + 3. Arket har 170 mm til
  // disse 2073 pikslene, så margen på 12 punkt er 12 / (170 / 25,4 × 72) × 2073 = 52 piksler.
  expect(forste.bredde).toBe(2073 + 2 * 52);
  expect(forste.hoyde).toBeGreaterThan(900 + 2 * 52);
  // Ruten i kolonne 5, rad 1, og sladden fra (100, 100) til (400, 180).
  expect(forste.piksel(52 + 550, 52 + 150)).toBe('#3214c8');
  expect(forste.piksel(52 + 100, 52 + 100)).toBe(SVART);
  expect(forste.piksel(52 + 399, 52 + 179)).toBe(SVART);
  expect(forste.piksel(52 + 400, 52 + 180)).toBe('#2814c8');
  // Nummermarkørene er like på bildet og i listen under.
  const pek = (y0: number, y1: number) => {
    for (let y = y0; y < y1; y++) {
      for (let x = 0; x < forste.bredde; x++) if (forste.piksel(x, y) === '#d8127d') return true;
    }
    return false;
  };
  expect(pek(52 + 560, 52 + 640)).toBe(true);
  expect(pek(52 + 910, forste.hoyde)).toBe(true);
});

test('Markdown-pakken har nummererte bilder uten kommentarene, og stier som finnes', async ({
  page,
}) => {
  const { markdown } = await lagTestfiler(page, testdokument);
  expect(markdown.navn).toBe('Tilbakemelding på påmeldingen.zip');
  const filer = unzipSync(markdown.bytes);
  expect(Object.keys(filer)).toEqual([
    'Tilbakemelding på påmeldingen.md',
    'bilder/bilde-1.png',
    'bilder/bilde-2.png',
  ]);
  const tekst = strFromU8(Object.values(filer)[0] as Uint8Array);
  const stier = [...tekst.matchAll(/\]\((.*?)\)/g)].map(([, sti]) => sti);
  expect(stier).toEqual(['bilder/bilde-1.png', 'bilder/bilde-2.png']);

  const [forste, andre] = stier.map((sti) => lesPng(filer[sti as string] as Uint8Array));
  expect([forste?.bredde, forste?.hoyde]).toEqual([2073, 900]);
  expect(forste?.piksel(550, 150)).toBe('#3214c8');
  // Utsnittet begynner i (200, 100). Hjørnet nederst til høyre er (1399, 799) i originalen.
  expect([andre?.bredde, andre?.hoyde]).toEqual([1200, 700]);
  expect(andre?.piksel(1199, 699)).toBe('#828cc8');
});

test('ingenting som er skjult, finnes i PNG, Markdown eller prompt', async ({ page }) => {
  const { markdown, png, prompt } = await lagTestfiler(page, hemmelig, 'hemmelig');
  const pakke = unzipSync(markdown.bytes);
  const [tekst, ...bilder] = Object.values(pakke) as [Uint8Array, ...Uint8Array[]];
  expect(bilder).toHaveLength(2);
  for (const bytes of [...png.map((f) => f.bytes), ...bilder]) {
    const { farger, deler } = lesPng(bytes);
    expect(farger).toContain(SVART);
    for (const farge of ['#c0ffee', '#facade']) expect(farger).not.toContain(farge);
    // Bare bildet selv, uten tekst, dato eller annet fra originalen.
    expect([...deler].filter((d) => !['IHDR', 'sRGB', 'IDAT', 'IEND'].includes(d))).toEqual([]);
    expect(Buffer.from(bytes).includes('HEMMELIG')).toBe(false);
  }
  for (const t of [strFromU8(tekst), prompt]) {
    expect(t).toContain('Synlig boks');
    expect(t).not.toContain('Røpet');
  }

  // Prøven ville merket det: uten sladd og beskjæring er begge fargene der.
  const [bilde] = hemmelig.blokker;
  if (bilde?.type !== 'illustrasjon') throw new Error('Mangler bilde');
  const beskjaering = { x: 0, y: 0, ...bilde.kildestorrelse };
  const aapent: Dokument = { ...hemmelig, blokker: [{ ...bilde, beskjaering, objekter: [] }] };
  const { png: helt } = await lagTestfiler(page, aapent, 'hemmelig');
  const { farger } = lesPng(helt[0]?.bytes as Uint8Array);
  for (const farge of ['#c0ffee', '#facade']) expect(farger).toContain(farge);
});

test('et lite bilde får plass til lesbare kommentarer, og et stort holder seg tegnbart', async ({
  page,
}) => {
  const [bilde] = testdokument.blokker.filter((b) => b.type === 'illustrasjon');
  if (!bilde) throw new Error('Mangler bilde');
  const smalt = { ...bilde, objekter: [], beskjaering: { x: 0, y: 0, bredde: 60, hoyde: 40 } };
  const kommentar = { punkt: { x: 30, y: 20 }, farge: '#D8127D' };
  const lang = Array.from({ length: 400 }, (_, i) => ({ ...kommentar, id: `k${i}`, tekst: 'Ja' }));
  const { png } = await lagTestfiler(page, {
    ...testdokument,
    blokker: [
      { ...smalt, id: 'a', kommentarer: [{ ...kommentar, id: 'k', tekst: 'Fjern ikonet.' }] },
      { ...bilde, id: 'b', objekter: [], kommentarer: lang },
    ],
  });
  const [lite, stort] = png.map((f) => lesPng(f.bytes));
  // 240 punkt til teksten og 12 på hver side, med 96 piksler per tomme.
  expect(lite?.bredde).toBe((240 + 24) / 0.75);
  expect(stort?.hoyde).toBeLessThanOrEqual(16_384);
  expect(stort?.farger.size).toBeGreaterThan(100);
});

test('uten tillatelse til å klargjøre bildet blir det ingen fil', async ({ page }) => {
  await expect(lagTestfiler(page, testdokument, 'feil maal')).rejects.toThrow(
    'Bilde 1 har ikke de målene',
  );
});
