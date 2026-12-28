import { readFile } from 'node:fs/promises';
import { devices, expect, type Locator, type Page, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { lesPdf, lesPng, limInnBilde } from '../src/test/nettleser';
import { limInn } from './utklipp';

const felt = (page: Page) => page.locator('.kommentarfelt');
const nummer = (page: Page) => page.locator('.nummer');
const markorer = (page: Page) => page.locator('.objekt[data-markor]');
const midten = async (sted: Locator) => {
  const boks = await sted.boundingBox();
  if (!boks) throw new Error('Finnes ikke på skjermen');
  return { x: boks.x + boks.width / 2, y: boks.y + boks.height / 2 };
};

/** Et sted i bildet som er valgt, i andeler av bredden og høyden. */
async function sted(page: Page, x: number, y: number) {
  const flate = await page.locator('figure:has(.tegning[data-valgt]) .bildeflate').boundingBox();
  if (!flate) throw new Error('Ingen valgt illustrasjon');
  return [flate.x + x * flate.width, flate.y + y * flate.height] as const;
}
const klikk = async (page: Page, x: number, y: number) =>
  page.mouse.click(...(await sted(page, x, y)));

async function dra(page: Page, fra: Locator, til: { x: number; y: number }) {
  const start = await midten(fra);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(til.x, til.y, { steps: 5 });
  await page.mouse.up();
}

/** Klar til å sette markører på et nytt bilde. */
async function start(page: Page) {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
  await limInnBilde(page, 1600, 900);
  await expect(page.locator('.tegning[data-valgt]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Nummerert kommentar' }).click();
}

/** Tre kommentarer på ett bilde, uten annet enn klikk og skriving. */
async function treKommentarer(page: Page) {
  await start(page);
  for (const [i, tekst] of ['En', 'To', 'Tre'].entries()) {
    await klikk(page, 0.2 + 0.2 * i, 0.3);
    await page.keyboard.type(tekst);
  }
  await expect(felt(page)).toHaveText(['En', 'To', 'Tre']);
}

test('klikk, skriv og klikk igjen, og lim inn neste skjermbilde rett fra forklaringen', async ({
  page,
}) => {
  await start(page);
  await klikk(page, 0.2, 0.3);
  await expect(felt(page)).toBeFocused();
  await page.keyboard.type('Større knapp');
  await page.keyboard.press('Shift+Enter');
  await page.keyboard.type('og mer luft');
  // Enter avslutter den siste, og et klikk til gir neste uten å velge verktøyet på nytt.
  await page.keyboard.press('Enter');
  await expect(page.locator('.dokument')).toBeFocused();
  await klikk(page, 0.7, 0.6);
  await page.keyboard.type('Bytt ikon');
  // Enter i den første fortsetter i den neste.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.keyboard.type('!');
  await expect(felt(page)).toHaveText(['Større knapp\nog mer luft', 'Bytt ikon!'], {
    useInnerText: true,
  });

  await limInnBilde(page, 1200, 600);
  await expect(page.locator('.tegning')).toHaveCount(2);
  await klikk(page, 0.5, 0.5);
  await page.keyboard.type('Neste');
  await expect(nummer(page)).toHaveCount(3);
  await page.keyboard.press('ControlOrMeta+Enter');
  await page.keyboard.type('Gjelder alle');
  await expect(page.locator('.dokument > p').last()).toHaveText('Gjelder alle');
});

test('markøren og forklaringen velger hverandre, og markøren flyttes uten å miste tekst', async ({
  page,
}) => {
  await treKommentarer(page);
  const forste = await midten(markorer(page).first());
  await page.mouse.click(forste.x, forste.y);
  await expect(felt(page).first()).toBeFocused();
  await felt(page).nth(2).click();
  await expect(markorer(page).nth(2)).toHaveAttribute('data-valgt', '');

  const [x, y] = await sted(page, 0.8, 0.7);
  await dra(page, markorer(page).nth(2), { x, y });
  const flyttet = await midten(markorer(page).nth(2));
  expect(Math.abs(flyttet.x - x)).toBeLessThan(1);
  expect(Math.abs(flyttet.y - y)).toBeLessThan(1);
  await expect(felt(page)).toHaveText(['En', 'To', 'Tre']);

  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+ArrowLeft');
  expect((await midten(markorer(page).nth(2))).x).toBeLessThan(flyttet.x - 1);
});

test('listen omorganiseres med tastatur og mus, og hvert steg kan angres og gjøres om', async ({
  page,
}) => {
  await treKommentarer(page);
  await page.keyboard.press('Alt+ArrowUp');
  await expect(felt(page)).toHaveText(['En', 'Tre', 'To']);
  // Skrivingen fortsetter i den samme kommentaren.
  await page.keyboard.type('!');
  await expect(felt(page)).toHaveText(['En', 'Tre!', 'To']);

  const over = await midten(nummer(page).first());
  await dra(page, nummer(page).nth(2), { x: over.x, y: over.y - 8 });
  await expect(felt(page)).toHaveText(['To', 'En', 'Tre!']);

  const steg = [
    ['En', 'Tre!', 'To'],
    ['En', 'Tre', 'To'],
    ['En', 'To', 'Tre'],
  ];
  for (const forventet of steg) {
    await page.keyboard.press('ControlOrMeta+z');
    await expect(felt(page)).toHaveText(forventet);
  }
  for (const forventet of [...steg.slice(0, 2).reverse(), ['To', 'En', 'Tre!']]) {
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(felt(page)).toHaveText(forventet);
    await expect(page.locator('.tegning[data-valgt]')).toHaveCount(1);
  }
});

test('markøren og teksten slettes og angres i ett steg', async ({ page }) => {
  await treKommentarer(page);
  await nummer(page).nth(1).click();
  await page.getByRole('menuitem', { name: 'Slett' }).click();
  await expect(felt(page)).toHaveText(['En', 'Tre']);
  await expect(markorer(page)).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(felt(page)).toHaveText(['En', 'To', 'Tre']);
  await expect(markorer(page)).toHaveCount(3);

  // Når teksten er visket ut, tar ett trykk til markøren, og skrivingen fortsetter i den over.
  await felt(page).nth(2).click();
  await page.keyboard.press('End');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace');
  await expect(felt(page)).toHaveText(['En', 'To']);
  await expect(felt(page).nth(1)).toBeFocused();
});

test('Ctrl+Z i en tom forklaring fjerner markøren som nettopp ble satt', async ({ page }) => {
  await start(page);
  await klikk(page, 0.5, 0.5);
  await expect(nummer(page)).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(nummer(page)).toHaveCount(0);
  await expect(page.locator('.tegning')).toHaveCount(1);
});

test('innlimt tekst mister formateringen, men beholder linjene', async ({ page }) => {
  await start(page);
  await klikk(page, 0.5, 0.5);
  await limInn(page, { tekst: 'En\nTo', html: '<h1>En</h1><p><b>To</b></p>' });
  await expect(felt(page)).toHaveText('En\nTo', { useInnerText: true });
  await expect(page.locator('.dokument h1')).toHaveCount(0);
});

/** Hver kommentar har sin farge, så den kan kjennes igjen også i en bildefil. */
const FARGER = { En: 'Oransje', To: 'Grønn', Tre: 'Blå' } as const;
const HEX = { En: '#cc4400', To: '#188245', Tre: '#1f66e5' } as const;
type Navn = keyof typeof FARGER;
/** Hvert bilde i rekkefølge, med bredden og kommentarene som hører til. */
type Fasit = { bredde: number; kommentarer: Navn[] }[];

test('angre og identitet: rekkefølge og numre er like på skjermen og i alle formater', async ({
  page,
}) => {
  await start(page);
  const kommenter = async (navn: Navn, x: number) => {
    await klikk(page, x, 0.5);
    await page.keyboard.type(navn);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Farge/ }).click();
    await page.getByRole('menuitemradio', { name: FARGER[navn] }).click();
    await page.keyboard.press('Escape');
  };
  await kommenter('En', 0.25);
  await kommenter('To', 0.75);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await limInnBilde(page, 1200, 600);
  await expect(page.locator('.tegning')).toHaveCount(2);
  await kommenter('Tre', 0.5);

  const for_: Fasit = [
    { bredde: 1600, kommentarer: ['En', 'To'] },
    { bredde: 1200, kommentarer: ['Tre'] },
  ];
  await kontroller(page, for_);

  await nummer(page).nth(1).click();
  await page.getByRole('menuitem', { name: 'Slett' }).click();
  const uten: Fasit = [
    { bredde: 1600, kommentarer: ['En'] },
    { bredde: 1200, kommentarer: ['Tre'] },
  ];
  await skjermen(page, uten);

  await page
    .locator('.tegning')
    .nth(1)
    .click({ position: { x: 5, y: 5 } });
  await page.getByRole('button', { name: 'Velg', exact: true }).click();
  await page.keyboard.press('Alt+ArrowUp');
  await kontroller(page, [...uten].reverse());

  // I motsatt rekkefølge: først flyttingen, så slettingen.
  await page.keyboard.press('ControlOrMeta+z');
  await skjermen(page, uten);
  await page.keyboard.press('ControlOrMeta+z');
  await kontroller(page, for_);
});

/** «1 En», «2 To» og så videre, slik de skal stå gjennom hele dokumentet. */
const nummerert = (fasit: Fasit) =>
  fasit.flatMap((b) => b.kommentarer).map((navn, i) => `${i + 1} ${navn}`);

async function skjermen(page: Page, fasit: Fasit) {
  const figurer = page.locator('figure:has(.tegning)');
  await expect(figurer).toHaveCount(fasit.length);
  let forrige = 0;
  for (const [i, { kommentarer }] of fasit.entries()) {
    const figur = figurer.nth(i);
    await expect(figur.locator('.kommentarfelt')).toHaveText(kommentarer);
    const numre = kommentarer.map(() => `${++forrige}`);
    await expect(figur.locator('.nummer')).toHaveText(numre);
    // Markørene på bildet, i samme rekkefølge.
    await expect(figur.locator('.tegning text')).toHaveText(numre);
  }
}

async function kontroller(page: Page, fasit: Fasit) {
  await skjermen(page, fasit);
  await page.getByRole('button', { name: 'Eksporter' }).click();
  const vindu = page.getByRole('dialog');
  const velg = (navn: string) => vindu.getByRole('radio', { name: navn }).check();
  const lastNed = async (navn: string) => {
    const nedlasting = page.waitForEvent('download');
    await vindu.getByRole('button', { name: `Last ned ${navn}` }).click();
    return new Uint8Array(await readFile(await (await nedlasting).path()));
  };

  await velg('PDF');
  const sider = await lesPdf(await lastNed('PDF'));
  expect(sider.flatMap((s) => s.bilder.map((b) => b.bredde))).toEqual(fasit.map((b) => b.bredde));
  const linjer = sider.flatMap(({ stykker }) =>
    stykker
      .filter((s) => s.tekst in FARGER)
      .map((s) => {
        const foran = stykker.find((n) => /^\d+$/.test(n.tekst) && Math.abs(n.y - s.y) < 3);
        return `${foran?.tekst} ${s.tekst}`;
      }),
  );
  expect(linjer).toEqual(nummerert(fasit));

  const iTekst = (tekst: string) =>
    [...tekst.matchAll(/Kommentar (\d+):\W*(\w+)/g)].map(([, n, navn]) => `${n} ${navn}`);
  await velg('Prompt');
  expect(iTekst(await vindu.getByRole('textbox', { name: 'Prompt' }).inputValue())).toEqual(
    nummerert(fasit),
  );
  await velg('Markdown');
  const pakke = Object.values(unzipSync(await lastNed('Markdown')));
  expect(iTekst(strFromU8(pakke[0] as Uint8Array))).toEqual(nummerert(fasit));
  expect(pakke.slice(1).map((fil) => lesPng(fil).bredde)).toEqual(fasit.map((b) => b.bredde));

  await velg('PNG');
  for (const [i, { kommentarer }] of fasit.entries()) {
    await velg(`Bilde ${i + 1}`);
    expect(numreIPng(await lastNed('PNG'))).toEqual(kommentarer.map((navn) => HEX[navn]));
  }
  await page.keyboard.press('Escape');
}

/** Fargene på numrene i listen under bildet, ovenfra og ned. */
function numreIPng(fil: Uint8Array): string[] {
  const { bredde, hoyde, piksel } = lesPng(fil);
  const kjente = new Set<string>(Object.values(HEX));
  const funnet: string[] = [];
  // Numrene står helt til venstre. Markørene på bildet begynner først en fjerdedel inn.
  for (let y = 0; y < hoyde; y++) {
    for (let x = 0; x < bredde / 8; x++) {
      const farge = piksel(x, y);
      if (kjente.has(farge) && funnet.at(-1) !== farge) funnet.push(farge);
    }
  }
  return funnet;
}

test.describe('på telefon', () => {
  const { defaultBrowserType: _, ...pixel } = devices['Pixel 7'];
  test.use(pixel);

  test('trykk, skriv og flytt i listen uten at siden blir bredere enn skjermen', async ({
    page,
  }) => {
    await start(page);
    for (const [x, tekst] of [
      [0.3, 'En litt lengre forklaring som går over flere linjer på en smal skjerm'],
      [0.7, 'To'],
    ] as const) {
      await page.touchscreen.tap(...(await sted(page, x, 0.4)));
      await expect(felt(page).last()).toBeFocused();
      await page.keyboard.type(tekst);
    }
    await nummer(page).nth(1).tap();
    await page.getByRole('menuitem', { name: 'Flytt opp i listen' }).tap();
    await expect(felt(page)).toHaveText(['To', /^En litt/]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
});
