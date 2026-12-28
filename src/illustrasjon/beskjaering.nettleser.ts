import { expect, type Page, test } from '@playwright/test';
import type { Illustrasjon, Objekt } from '../dokument/skjema';
import type { Redaktor } from '../redigering/redaktor';
import { lesPng } from '../test/nettleser';
import { apne, bildet, dra, settZoom } from '../test/tegning';
import { testdokument } from '../test/testdokument';

const startBeskjaering = (page: Page) =>
  page.evaluate(async () => {
    const { vekslBeskjaering } = await import(
      /* @vite-ignore */ '/src/illustrasjon/beskjaering/handlinger.ts' as string
    );
    (window as unknown as { redaktor: Redaktor }).redaktor.utfor(vekslBeskjaering);
  });

const UTSNITT = { x: 200, y: 100, bredde: 1200, hoyde: 700 };

for (const { zoom, tetthet } of [
  { zoom: 1, tetthet: 1 },
  { zoom: 0.5, tetthet: 2 },
  { zoom: 1.5, tetthet: 1.5 },
  { zoom: 2, tetthet: 3 },
]) {
  test.describe(`zoom ${zoom} og pikseltetthet ${tetthet}`, () => {
    test.use({ deviceScaleFactor: tetthet, viewport: { width: 1700, height: 1300 } });

    test('målet ligger samme sted i utsnittet, og utsnittet følger pekeren', async ({ page }) => {
      // 600 piksler på skjermen er 450 punkt på arket.
      await apne(page, null, { beskjaering: UTSNITT, visningsbredde: 450 });
      await settZoom(page, zoom);
      const ramme = await page.locator('.bildeflate').boundingBox();
      if (!ramme) throw new Error('Mangler bildet');
      expect(ramme.width).toBeCloseTo(600 * zoom, 1);
      expect(ramme.height).toBeCloseTo(350 * zoom, 1);

      // Målet (1000, 500) er hjørnet mellom fire ruter, og ligger (400, 200) fra hjørnet.
      const skjerm = lesPng(await page.screenshot());
      const farge = (dx: number, dy: number) =>
        skjerm.piksel(
          Math.round((ramme.x + 400 * zoom) * tetthet) + dx,
          Math.round((ramme.y + 200 * zoom) * tetthet) + dy,
        );
      // Nettleseren jevner ut overgangen mellom to kildepiksler, så prøven tas like utenfor den.
      const d = Math.ceil((zoom * tetthet) / 2) + 2;
      // Rød er kolonne × 10, grønn rad × 20.
      expect(farge(-d, -d)).toBe('#5a50c8');
      expect(farge(d, -d)).toBe('#6450c8');
      expect(farge(-d, d)).toBe('#5a64c8');
      expect(farge(d, d)).toBe('#6464c8');
    });

    test('beskjæringen treffer pikslene pekeren viser', async ({ page }) => {
      await apne(page, 'velg');
      await settZoom(page, zoom);
      await startBeskjaering(page);
      await dra(page, [
        [200, 100],
        [1400, 800],
      ]);
      const { x, y, bredde, hoyde } = (await bildet(page)).beskjaering;
      // Hele bildet vises 642 bredt, og avrundingen til hele piksler gir inntil én til.
      const slingring = 1600 / 642 / zoom + 1;
      for (const [faktisk, onsket] of [
        [x, 200],
        [y, 100],
        [x + bredde, 1400],
        [y + hoyde, 800],
      ] as const) {
        expect(Number.isInteger(faktisk)).toBe(true);
        expect(Math.abs(faktisk - onsket)).toBeLessThanOrEqual(slingring);
      }
    });
  });
}

test('hele kanten kan dras, og et feiltrykk gir ikke et bittelite utsnitt', async ({ page }) => {
  await apne(page, 'velg');
  await startBeskjaering(page);
  const beskjaering = async () => (await bildet(page)).beskjaering;

  // Midt mellom håndtakene på venstre kant. Bare den kanten flyttes.
  await dra(page, [
    [3, 270],
    [320, 270],
  ]);
  const etter = await beskjaering();
  expect(Math.abs(etter.x - 317)).toBeLessThan(5);
  expect(etter).toEqual({ x: etter.x, y: 0, bredde: 1600 - etter.x, hoyde: 900 });

  // Utenfor utsnittet tegnes et nytt, men ikke når draget bare er en strek.
  await dra(page, [
    [100, 300],
    [250, 305],
  ]);
  expect(await beskjaering()).toEqual(etter);
  await dra(page, [
    [50, 100],
    [250, 500],
  ]);
  const nytt = await beskjaering();
  expect(Math.abs(nytt.x - 50)).toBeLessThan(5);
  expect(Math.abs(nytt.hoyde - 400)).toBeLessThan(6);
});

test('viser hva som faller utenfor før beskjæringen er ferdig, og kan avbrytes', async ({
  page,
}) => {
  const { objekter: alle, kommentarer } = testdokument.blokker[2] as Illustrasjon;
  const [pil, boks] = alle;
  await apne(page, 'velg', { objekter: [pil as Objekt, boks as Objekt], kommentarer });
  await page.keyboard.press('Escape');
  await startBeskjaering(page);
  const for_ = await bildet(page);
  const info = page.locator('.beskjaeringsinfo');
  await expect(info).toHaveText('1600 × 900 piksler');

  // Pilen går til (1000, 500) og kommentarene er på (300, 600) og (1400, 800), så alle tre er
  // utenfor det nye utsnittet. Boksen peker på (1200, 200).
  const nytt: [number, number][] = [
    [1100, 100],
    [1500, 400],
  ];
  await dra(page, nytt, false);
  await expect(info).toContainText('Faller utenfor: Pil, Kommentar «Flytt feltet hit.»');
  await expect(info).not.toContainText('Tekstboks');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await bildet(page)).toEqual(for_);
  await expect(info).toHaveText('1600 × 900 piksler');
  await expect(page.locator('.kommentarer li')).toHaveCount(2);

  await dra(page, nytt);
  const { beskjaering, objekter } = await bildet(page);
  expect(beskjaering.bredde).toBeLessThan(410);
  expect(objekter).toEqual(for_.objekter);
  // De er bare skjult, og kommer tilbake når bildet utvides.
  await expect(page.locator('.kommentarer li')).toHaveCount(0);
  // Kanten som ble dratt sist, finjusteres med piltastene. Hele draget er ett angretrinn.
  await page.keyboard.press('ArrowRight');
  expect((await bildet(page)).beskjaering).toEqual({ ...beskjaering, x: beskjaering.x + 1 });
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await bildet(page)).toEqual(for_);

  // Enter avslutter uten å skrive i dokumentet.
  await page.keyboard.press('Enter');
  await expect(info).toHaveCount(0);
  await expect(page.locator('.dokument > figure + p')).toHaveText('Under bildet');
});
