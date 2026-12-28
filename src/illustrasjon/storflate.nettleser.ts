import { expect, type Page, test } from '@playwright/test';
import type { Objekt, Punkt, Rekt } from '../dokument/skjema';
import type { Redaktor } from '../redigering/redaktor';
import { visTestdokument } from '../test/nettleser';
import {
  apne,
  avsnitt,
  bildet,
  dokument,
  dra,
  naer,
  objekter,
  paaSkjermen,
  siste,
  startBeskjaering,
} from '../test/tegning';

const BESKJAERING = { x: 200, y: 100, bredde: 1200, hoyde: 700 };

const rektangel = (rekt: Rekt): Objekt => ({
  type: 'rektangel',
  id: 'rektangel',
  rekt,
  plassertI: { x: 0, y: 0, bredde: 1600, hoyde: 900 },
  farge: '#D8127D',
  tykkelse: 4,
  dekkevne: 1,
  fyll: '#FFFFFF',
  hjorneradius: 0,
});

const flaten = (page: Page) => page.locator('.storflate');
const lupen = (page: Page) => page.locator('.lupe');

/** Benken mangler skallet, som holder skrivebordet innenfor skjermen. */
const somIAppen = (page: Page) =>
  page.addStyleTag({ content: '.skrivebord{position:fixed;inset:0;padding-block:24px}' });

async function apneStor(page: Page, ...valg: [verktoy: string, over?: Parameters<typeof apne>[2]]) {
  await apne(page, ...valg);
  await somIAppen(page);
  // Fra dokumentet er det alltid plass til et dobbeltklikk nederst i hjørnet av bildet.
  const bilde = await page.locator('.bildeflate').boundingBox();
  if (!bilde) throw new Error('Mangler bilde');
  await page.mouse.dblclick(bilde.x + bilde.width - 6, bilde.y + bilde.height - 6);
  await expect(flaten(page)).toBeVisible();
}

/** Der et punkt i kilden er på skjermen, regnet ut av nettleseren. */
const stedet = async (page: Page, x: number, y: number): Promise<Punkt> => {
  const [p] = await paaSkjermen(page, [{ x, y }]);
  if (!p) throw new Error('Mangler punkt');
  return p;
};
/** Punktet i kilden under et sted på skjermen, også regnet ut av nettleseren. */
const kilden = (page: Page, p: Punkt): Promise<Punkt> =>
  page.evaluate(({ x, y }) => {
    const matrise = document.querySelector<SVGSVGElement>('.tegning')?.getScreenCTM()?.inverse();
    const k = new DOMPoint(x, y).matrixTransform(matrise);
    return { x: k.x, y: k.y };
  }, p);
const skala = async (page: Page) =>
  (await stedet(page, 1000, 0)).x / 1000 - (await stedet(page, 0, 0)).x / 1000;

const vekslLupe = (page: Page) =>
  page.evaluate(async () => {
    const { vekslLupe } = await import(
      /* @vite-ignore */ '/src/illustrasjon/handlinger.ts' as string
    );
    (window as unknown as { redaktor: Redaktor }).redaktor.utfor(vekslLupe);
  });

const vekslHaand = (page: Page) =>
  page.evaluate(async () => {
    const { velgHaand } = await import(
      /* @vite-ignore */ '/src/illustrasjon/handlinger.ts' as string
    );
    (window as unknown as { redaktor: Redaktor }).redaktor.utfor(velgHaand);
  });

/** Ctrl og hjulet, så mange hakk. Negativt zoomer inn. */
async function hjul(page: Page, sted: Punkt, hakk: number) {
  await page.mouse.move(sted.x, sted.y);
  await page.keyboard.down('Control');
  for (let i = 0; i < Math.abs(hakk); i++) await page.mouse.wheel(0, 100 * Math.sign(hakk));
  await page.keyboard.up('Control');
}

/** Midten av det lupen viser, i kildepiksler. */
const siktepunkt = (page: Page): Promise<Punkt> =>
  lupen(page)
    .locator(':scope > svg')
    .evaluate((e) => {
      const { x, y, width, height } = (e as SVGSVGElement).viewBox.baseVal;
      return { x: x + width / 2, y: y + height / 2 };
    });

for (const { hakk, tetthet } of [
  { hakk: 3, tetthet: 2 },
  { hakk: 0, tetthet: 1 },
  { hakk: -5, tetthet: 1.5 },
  { hakk: -12, tetthet: 1 },
]) {
  test.describe(`${hakk} zoomhakk og pikseltetthet ${tetthet}`, () => {
    test.use({ deviceScaleFactor: tetthet, viewport: { width: 1300, height: 850 } });

    test('markeringen treffer målet i den store flaten, og står der etterpå', async ({ page }) => {
      await apneStor(page, 'pil', { beskjaering: BESKJAERING });
      const maal = { x: 1000, y: 500 };
      const { x, y } = await stedet(page, maal.x, maal.y);
      // Musen står alltid på en hel skjermpiksel.
      const peker = { x: Math.round(x), y: Math.round(y) };
      const under = await kilden(page, peker);
      await hjul(page, peker, hakk);
      // Punktet under pekeren står i ro.
      const etter = await stedet(page, under.x, under.y);
      expect(Math.hypot(etter.x - peker.x, etter.y - peker.y)).toBeLessThan(0.05);
      const for_ = await stedet(page, maal.x, maal.y);
      // Hjulet alene flytter utsynet.
      await page.mouse.wheel(60, 40);
      const flyttet = await stedet(page, maal.x, maal.y);
      // Playwright oppgir hjulet i fysiske piksler.
      expect(flyttet.x).toBeCloseTo(for_.x - 60 / tetthet, 1);
      expect(flyttet.y).toBeCloseTo(for_.y - 40 / tetthet, 1);

      const piksel = 1 / (await skala(page));
      await dra(page, [
        [maal.x - 90 * piksel, maal.y - 80 * piksel],
        [maal.x, maal.y],
      ]);
      const pil = await siste(page);
      if (pil?.type !== 'linje') throw new Error('Mangler pil');
      expect(Math.hypot(pil.til.x - maal.x, pil.til.y - maal.y)).toBeLessThan(piksel + 0.02);

      // Håndtaket sitter på spissen og er like stort.
      const [spiss, haandtak] = [
        await stedet(page, pil.til.x, pil.til.y),
        await page.locator('[data-haandtak="til"]').boundingBox(),
      ];
      expect((haandtak?.x ?? 0) + 12).toBeCloseTo(spiss.x, 0);
      expect((haandtak?.y ?? 0) + 12).toBeCloseTo(spiss.y, 0);
      expect(haandtak?.width).toBeCloseTo(24, 1);

      for (const tast of ['0', '+', '+', '1', '-', '0']) await page.keyboard.press(tast);
      expect(await siste(page)).toEqual(pil);

      // I dokumentet er målet (1000 - 200) / 1200 inn og (500 - 100) / 700 ned i bildet.
      for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
      await expect(flaten(page)).toHaveCount(0);
      const bilde = await page.locator('.bildeflate').boundingBox();
      if (!bilde) throw new Error('Mangler bilde');
      const iDokumentet = await stedet(page, maal.x, maal.y);
      expect(iDokumentet.x).toBeCloseTo(bilde.x + (bilde.width * 2) / 3, 0);
      expect(iDokumentet.y).toBeCloseTo(bilde.y + (bilde.height * 4) / 7, 0);
      expect(await siste(page)).toEqual(pil);
    });
  });
}

test('lupen viser fire ganger forstørrelse, med punktet som registreres i midten', async ({
  page,
}) => {
  await apneStor(page, 'pil');
  // Rutene i testbildet er 100 × 100. Skillet ved x = 500 er litt til høyre for pekeren.
  const naer = await stedet(page, 490, 350);
  const peker = { x: Math.round(naer.x), y: Math.round(naer.y) };
  await page.mouse.move(peker.x, peker.y);
  await expect(lupen(page)).toHaveCount(0);
  await page.keyboard.down('Alt');
  await expect(lupen(page)).toBeVisible();

  const kilde = await kilden(page, peker);
  const sikte = await siktepunkt(page);
  expect(sikte.x).toBeCloseTo(kilde.x, 1);
  expect(sikte.y).toBeCloseTo(kilde.y, 1);

  const lupe = await lupen(page).boundingBox();
  if (!lupe) throw new Error('Mangler lupe');
  const midt = { x: lupe.x + lupe.width / 2, y: lupe.y + lupe.height / 2 };
  expect(Math.hypot(midt.x - peker.x, midt.y - peker.y)).toBeGreaterThan(lupe.width / 2);
  const skille = midt.x + (500 - kilde.x) * 4 * (await skala(page));
  const bilde = (await page.screenshot()).toString('base64');
  const [venstre, hoyre] = await page.evaluate(
    async ({ bilde, punkter }) => {
      const kart = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${bilde}`)).blob(),
      );
      const ctx = new OffscreenCanvas(kart.width, kart.height).getContext('2d');
      ctx?.drawImage(kart, 0, 0);
      return punkter.map(([x, y]) => [...(ctx?.getImageData(x, y, 1, 1).data ?? [])].slice(0, 3));
    },
    {
      bilde,
      punkter: [skille - 3, skille + 3].map(
        (x) => [Math.round(x), Math.round(midt.y + 30)] as const,
      ),
    },
  );
  // Rød er kolonne × 10 og grønn er rad × 20.
  expect(venstre).toEqual([40, 60, 200]);
  expect(hoyre).toEqual([50, 60, 200]);

  // Med låst retning viser den enden slik den blir, ikke der pekeren er.
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.move(peker.x + 200, peker.y + 37, { steps: 3 });
  await expect.poll(async () => (await siktepunkt(page)).x).toBeGreaterThan(sikte.x + 100);
  const ende = await siktepunkt(page);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const pil = await siste(page);
  if (pil?.type !== 'linje') throw new Error('Mangler pil');
  expect(pil.fra.y).toBe(pil.til.y);
  expect(ende.x).toBeCloseTo(pil.til.x, 3);
  expect(ende.y).toBeCloseTo(pil.til.y, 3);
  await page.keyboard.up('Alt');
  await expect(lupen(page)).toHaveCount(0);
});

test('lupen viser punktet en nummermarkør peker på, og ikke markøren', async ({ page }) => {
  await apneStor(page, 'nummermarkor');
  // Dobbeltklikket som åpnet flaten, laget ingen kommentar.
  expect((await bildet(page)).kommentarer).toEqual([]);
  const punktet = async () => (await bildet(page)).kommentarer.at(-1)?.punkt;
  const MARKOR = ':is(path, text)';
  /** Drar med Alt nede, og sammenligner lupen med det som blir registrert. */
  const draMedLupe = async (fra: Punkt, til: Punkt) => {
    const [a, b] = [await stedet(page, fra.x, fra.y), await stedet(page, til.x, til.y)];
    await page.keyboard.down('Alt');
    await page.mouse.move(Math.round(a.x), Math.round(a.y));
    await page.mouse.down();
    await page.mouse.move(Math.round(b.x), Math.round(b.y), { steps: 4 });
    await expect(lupen(page)).toBeVisible();
    await expect(page.locator('.tegning').locator(MARKOR)).not.toHaveCount(0);
    await expect(lupen(page).locator(MARKOR)).toHaveCount(0);
    const sikte = await siktepunkt(page);
    await page.mouse.up();
    await page.keyboard.up('Alt');
    expect(await punktet()).toEqual(naer(sikte.x, sikte.y, 1));
    return sikte;
  };
  const ny = await draMedLupe({ x: 300, y: 300 }, { x: 420, y: 340 });
  expect(ny).toEqual(naer(420, 340, 0));
  await page.keyboard.press('Escape');
  // Flyttet ut over kanten blir den stående på bildet.
  const flyttet = await draMedLupe(ny, { x: -5, y: 400 });
  expect(flyttet.x).toBe(0);
});

test('beskjæringen treffer kanten lupen viser, og utsynet følger med', async ({ page }) => {
  await apneStor(page, 'velg', { beskjaering: BESKJAERING });
  await startBeskjaering(page);
  // Hele originalen vises, og målene ligger oppå flaten.
  const flate = await page.locator('.utsyn').boundingBox();
  const [oppe, nede] = [await stedet(page, 0, 0), await stedet(page, 1600, 900)];
  if (!flate) throw new Error('Mangler flaten');
  expect(oppe.x).toBeGreaterThanOrEqual(flate.x);
  expect(nede.x).toBeLessThanOrEqual(flate.x + flate.width);
  const info = page.locator('.beskjaeringsinfo');
  await expect(info).toHaveText('1200 × 700 piksler');
  await expect(info).toBeInViewport({ ratio: 1 });

  // Zoomer inn på hjørnet nede til høyre, og legger det på (1385, 777).
  await hjul(page, await stedet(page, 1400, 800), -8);
  const zoom = await skala(page);
  const [fra, til] = [await stedet(page, 1400, 800), await stedet(page, 1385, 777)];
  await page.keyboard.down('Alt');
  // Litt ved siden av midten av håndtaket. Avstanden beholdes.
  await page.mouse.move(fra.x + 5, fra.y + 4);
  await page.mouse.down();
  await page.mouse.move(til.x + 5, til.y + 4, { steps: 4 });
  await expect(lupen(page)).toBeVisible();
  await expect(info).toHaveText('1185 × 677 piksler');
  // Lupen viser det samme som flaten: også det som er dempet utenfor beskjæringen.
  await expect(lupen(page).locator('.utenfor-utsnittet')).toHaveCount(1);
  expect(await siktepunkt(page)).toEqual(naer(1385, 777, 3));
  await page.mouse.up();
  await page.keyboard.up('Alt');
  expect((await bildet(page)).beskjaering).toEqual({ x: 200, y: 100, bredde: 1185, hoyde: 677 });
  // Zoomen er den samme etterpå, så neste kant kan tas med en gang.
  expect(await skala(page)).toBeCloseTo(zoom, 6);

  // Mellomrom flytter utsynet i stedet for beskjæringen.
  const for_ = await stedet(page, 1000, 500);
  await page.keyboard.down(' ');
  await page.mouse.move(600, 400);
  await page.mouse.down();
  await page.mouse.move(570, 380, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.up(' ');
  expect(await stedet(page, 1000, 500)).toEqual(naer(for_.x - 30, for_.y - 20, 1));
  // Det gjør hånden også.
  await vekslHaand(page);
  await page.mouse.move(570, 380);
  await page.mouse.down();
  await page.mouse.move(600, 400, { steps: 3 });
  await page.mouse.up();
  expect(await stedet(page, 1000, 500)).toEqual(naer(for_.x, for_.y, 1));
  expect((await bildet(page)).beskjaering).toEqual({ x: 200, y: 100, bredde: 1185, hoyde: 677 });
  await vekslHaand(page);

  // Escape avslutter beskjæringen, og hele resultatet vises. Neste Escape går til dokumentet.
  await page.keyboard.press('Escape');
  await expect(info).toHaveCount(0);
  await expect(flaten(page)).toBeVisible();
  const [a, b] = [await stedet(page, 200, 100), await stedet(page, 1385, 777)];
  expect(a.x).toBeGreaterThanOrEqual(flate.x);
  expect(b.x).toBeLessThanOrEqual(flate.x + flate.width);
  expect(b.x - a.x).toBeGreaterThan(flate.width * 0.6);
  await page.keyboard.press('Escape');
  await expect(flaten(page)).toHaveCount(0);
});

test('lupen viser den nye kanten når en beskjæring tegnes utenfor bildet', async ({ page }) => {
  await apneStor(page, 'velg');
  await startBeskjaering(page);
  const [fra, til] = [await stedet(page, 1300, 300), await stedet(page, 1650, 600)];
  await page.keyboard.down('Alt');
  await page.mouse.move(fra.x, fra.y);
  await page.mouse.down();
  await page.mouse.move(til.x, til.y, { steps: 4 });
  await expect.poll(async () => (await siktepunkt(page)).x).toBe(1600);
  const { y } = await siktepunkt(page);
  await page.mouse.up();
  await page.keyboard.up('Alt');
  const { beskjaering: r } = await bildet(page);
  expect(r.x + r.bredde).toBe(1600);
  expect(r.y + r.hoyde).toBe(y);
});

test('utsnitt og sladd dekker det lupen viste', async ({ page }) => {
  for (const verktoy of ['utsnitt', 'sladd']) {
    await apneStor(page, verktoy);
    const [fra, til] = [await stedet(page, 300, 200), await stedet(page, 620, 430)];
    await page.keyboard.down('Alt');
    await page.mouse.move(Math.round(fra.x), Math.round(fra.y));
    await page.mouse.down();
    await page.mouse.move(Math.round(til.x), Math.round(til.y), { steps: 4 });
    await expect(lupen(page)).toBeVisible();
    const sikte = await siktepunkt(page);
    await page.mouse.up();
    await page.keyboard.up('Alt');
    const nytt = await siste(page);
    if (nytt?.type !== 'utsnitt' && nytt?.type !== 'sladd') throw new Error(`Mangler ${verktoy}`);
    const r = nytt.type === 'utsnitt' ? nytt.kilde : nytt.rekt;
    expect({ x: r.x + r.bredde, y: r.y + r.hoyde }).toEqual(naer(sikte.x, sikte.y, 1));
  }
});

for (const stor of [false, true]) {
  test(`lupen er klar til det neste målet rett etter skriving, ${stor ? 'stort' : 'på arket'}`, async ({
    page,
  }) => {
    await (stor ? apneStor : apne)(page, 'tekstboks-peker');
    await dra(page, [
      [400, 300],
      [700, 500],
    ]);
    const felt = page.locator('.tekstfelt');
    await expect(felt).toBeFocused();
    await page.keyboard.type('Tekst en');

    // Over teksten det skrives i, er lupen i veien.
    const boks = await felt.boundingBox();
    if (!boks) throw new Error('Mangler skrivefelt');
    await page.keyboard.down('Alt');
    await page.mouse.move(boks.x + boks.width / 2, boks.y + boks.height / 2, { steps: 2 });
    await expect(lupen(page)).toHaveCount(0);

    const neste = await stedet(page, 1200, 250);
    const peker = { x: Math.round(neste.x), y: Math.round(neste.y) };
    await page.mouse.move(peker.x, peker.y, { steps: 3 });
    await expect(lupen(page)).toBeVisible();
    await expect(felt).toBeFocused();
    const sikte = await siktepunkt(page);
    await page.keyboard.up('Alt');
    await expect(lupen(page)).toHaveCount(0);

    // Med bryteren på er den borte mens det skrives, også med Alt og en bokstav.
    await vekslLupe(page);
    await page.mouse.move(peker.x + 1, peker.y);
    await page.mouse.move(peker.x, peker.y);
    await expect(lupen(page)).toBeVisible();
    await page.keyboard.type('!');
    await expect(lupen(page)).toHaveCount(0);
    await page.keyboard.press('Alt+x');
    await expect(lupen(page)).toHaveCount(0);

    // Målet er der lupen viste, alt når knappen trykkes ned.
    await page.mouse.move(peker.x + 1, peker.y);
    await page.mouse.move(peker.x, peker.y);
    await expect(lupen(page)).toBeVisible();
    await page.mouse.down();
    await page.mouse.move(peker.x + 40, peker.y + 120, { steps: 3 });
    await page.mouse.up();
    await page.keyboard.type('Tekst to');
    const alle = await objekter(page);
    expect(alle).toHaveLength(2);
    const ny = alle.at(-1);
    if (ny?.type !== 'tekstboks') throw new Error('Mangler tekstboks');
    expect(ny.pekere[0]?.maal).toEqual(naer(sikte.x, sikte.y, 1));
  });
}

test('lupen følger håndtaket som flyttes med piltastene når bryteren er på', async ({ page }) => {
  await apne(page, 'velg', { objekter: [rektangel({ x: 400, y: 300, bredde: 300, hoyde: 200 })] });
  await page.evaluate(async () => {
    const { velgObjekt, vekslLupe } = await import(
      /* @vite-ignore */ '/src/illustrasjon/handlinger.ts' as string
    );
    const { redaktor } = window as unknown as { redaktor: { utfor: (k: unknown) => void } };
    redaktor.utfor(velgObjekt('bilde', 'rektangel', 'so'));
    redaktor.utfor(vekslLupe);
  });
  await expect(lupen(page)).toBeVisible();
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(async () => (await siktepunkt(page)).x).toBeCloseTo(710, 4);
  expect((await siktepunkt(page)).y).toBeCloseTo(500, 4);
  expect(await siste(page)).toMatchObject({ rekt: { x: 400, bredde: 310 } });
});

test('små markeringer kan både flyttes og endres når bildet vises lite', async ({ page }) => {
  await apneStor(page, 'velg', {
    objekter: [rektangel({ x: 700, y: 400, bredde: 60, hoyde: 40 })],
  });
  await hjul(page, { x: 640, y: 400 }, 5);
  const maal = await skala(page);
  expect(60 * maal).toBeLessThan(20);
  const midt = await stedet(page, 730, 420);
  await page.mouse.click(midt.x, midt.y);
  await expect(page.locator('.haandtak')).toHaveCount(4);

  await page.mouse.move(midt.x, midt.y);
  await page.mouse.down();
  await page.mouse.move(midt.x + 50, midt.y + 20, { steps: 3 });
  await page.mouse.up();
  const flyttet = await siste(page);
  expect(flyttet).toMatchObject({ rekt: { bredde: 60, hoyde: 40 } });
  if (flyttet?.type !== 'rektangel') throw new Error('Mangler rektangel');
  expect(flyttet.rekt.x).toBeGreaterThan(750);

  const { x, y, bredde, hoyde } = flyttet.rekt;
  const hjorne = await stedet(page, x + bredde, y + hoyde);
  await page.mouse.move(hjorne.x, hjorne.y);
  await page.mouse.down();
  await page.mouse.move(hjorne.x + 40, hjorne.y + 40, { steps: 3 });
  await page.mouse.up();
  const endret = await siste(page);
  if (endret?.type !== 'rektangel') throw new Error('Mangler rektangel');
  expect(endret.rekt.x).toBeCloseTo(x, 5);
  expect(endret.rekt.bredde).toBeGreaterThan(bredde + 30 / maal);
});

test('mellomrom, musehjulet, hånden og piltastene flytter utsnittet uten å tegne', async ({
  page,
}) => {
  await apneStor(page, 'rektangel');
  const drag = async (knapp: 'left' | 'middle' = 'left') => {
    const for_ = await stedet(page, 800, 450);
    await page.mouse.move(600, 400);
    await page.mouse.down({ button: knapp });
    await page.mouse.move(640, 370, { steps: 3 });
    await page.mouse.up({ button: knapp });
    const etter = await stedet(page, 800, 450);
    return { x: Math.round(etter.x - for_.x), y: Math.round(etter.y - for_.y) };
  };
  await page.keyboard.down(' ');
  expect(await drag()).toEqual({ x: 40, y: -30 });
  await page.keyboard.up(' ');
  expect(await drag('middle')).toEqual({ x: 40, y: -30 });
  const for_ = await stedet(page, 800, 450);
  await page.keyboard.press('ArrowRight');
  expect((await stedet(page, 800, 450)).x).toBeCloseTo(for_.x - 40, 1);
  expect(await objekter(page)).toHaveLength(0);

  // Med verktøyet «Velg» flytter et drag på bildet også utsnittet. Med et tegneverktøy tegner det.
  expect(await drag()).toEqual({ x: 0, y: 0 });
  expect(await objekter(page)).toHaveLength(1);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.mouse.move(300, 700);
  await page.mouse.down();
  const start = await stedet(page, 800, 450);
  await page.mouse.move(330, 700, { steps: 3 });
  await page.mouse.up();
  expect((await stedet(page, 800, 450)).x).toBeCloseTo(start.x + 30, 1);
  expect(await objekter(page)).toHaveLength(1);
});

test('Tilbake går til samme sted i dokumentet', async ({ page }) => {
  const doc = dokument();
  const fyll = Array.from({ length: 30 }, (_, i) => avsnitt(`Avsnitt ${i}`));
  await visTestdokument(page, { ...doc, blokker: [...fyll, ...doc.blokker, ...fyll] });
  await somIAppen(page);
  await page.locator('.tegning').click({ position: { x: 5, y: 5 } });
  const plass = async () => (await page.locator('.bildeflate').boundingBox())?.y;
  const for_ = await plass();
  await page.locator('.tegning').dblclick({ position: { x: 60, y: 60 } });
  await expect(flaten(page)).toBeVisible();
  await page.mouse.wheel(0, 200);
  await page.getByRole('button', { name: 'Tilbake til dokumentet' }).click();
  await expect(flaten(page)).toHaveCount(0);
  expect(await plass()).toBe(for_);
  await expect(page.locator('.tegning[data-valgt]')).toHaveCount(1);
});

test.describe('berøring', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 420, height: 800 } });

  const fingre = async (page: Page) => {
    const cdp = await page.context().newCDPSession(page);
    return (type: 'touchStart' | 'touchMove' | 'touchEnd', ...punkter: Punkt[]) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: punkter.map((p, id) => ({ ...p, id })),
      });
  };

  test('en finger beskjærer, og lupen viser kanten den dekker', async ({ page }) => {
    await apneStor(page, 'velg');
    await startBeskjaering(page);
    const send = await fingre(page);
    // Kanten til høyre, midt på.
    const kant = await stedet(page, 1600, 450);
    await send('touchStart', kant);
    await send('touchMove', { x: kant.x - 40, y: kant.y + 5 });
    await send('touchMove', { x: kant.x - 120, y: kant.y + 12 });
    await expect(lupen(page)).toBeVisible();
    await expect.poll(async () => (await siktepunkt(page)).x).toBeLessThan(1400);
    const sikte = await siktepunkt(page);
    await send('touchEnd');
    await expect(lupen(page)).toHaveCount(0);
    expect((await bildet(page)).beskjaering).toEqual({
      x: 0,
      y: 0,
      bredde: Math.round(sikte.x),
      hoyde: 900,
    });
  });

  test('to fingre zoomer og flytter, og lupen kommer når en finger sikter', async ({ page }) => {
    await apneStor(page, 'pil');
    const send = await fingre(page);
    const [a, b] = [
      { x: 150, y: 400 },
      { x: 250, y: 420 },
    ];
    await send('touchStart', a);
    // Den første fingeren rekker å begynne på en strek.
    await send('touchMove', { x: a.x - 10, y: a.y });
    await send('touchStart', { x: a.x - 10, y: a.y }, b);
    const midt = await kilden(page, { x: 195, y: 410 });
    const for_ = await skala(page);
    await send('touchMove', { x: 110, y: 390 }, { x: 290, y: 426 });
    await send('touchMove', { x: 70, y: 380 }, { x: 330, y: 432 });
    // Midtpunktet følger fingrene, og avstanden mellom dem avgjør zoomen.
    const zoom = Math.hypot(260, 52) / Math.hypot(110, 20);
    await expect.poll(async () => (await skala(page)) / for_).toBeCloseTo(zoom, 3);
    const etter = await kilden(page, { x: 200, y: 406 });
    expect(etter.x).toBeCloseTo(midt.x, 2);
    expect(etter.y).toBeCloseTo(midt.y, 2);
    await send('touchEnd');
    expect(await objekter(page)).toHaveLength(0);
    await expect(lupen(page)).toHaveCount(0);

    await send('touchStart', { x: 100, y: 350 });
    await send('touchMove', { x: 200, y: 420 });
    await expect(lupen(page)).toBeVisible();
    const lupe = await lupen(page).boundingBox();
    // Over fingeren, og helt inne på skjermen.
    expect((lupe?.y ?? 0) + (lupe?.height ?? 0)).toBeLessThan(420);
    expect(lupe?.x).toBeGreaterThanOrEqual(0);
    const sikte = await siktepunkt(page);
    await send('touchEnd');
    await expect(lupen(page)).toHaveCount(0);
    const pil = await siste(page);
    if (pil?.type !== 'linje') throw new Error('Mangler pil');
    expect(pil.til.x).toBeCloseTo(sikte.x, 3);
    expect(pil.til.y).toBeCloseTo(sikte.y, 3);
  });
});
