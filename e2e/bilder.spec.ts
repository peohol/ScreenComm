import { readFile } from 'node:fs/promises';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { lesPdf } from '../src/test/nettleser';

interface Utklipp {
  bilder?: { navn: string; type?: string; farge?: string; storrelse?: [number, number] }[];
  tekst?: string;
  html?: string;
}

/** Sender en innliming, et drag eller et slipp med de samme dataene som nettleseren ville gitt. */
const send = (
  page: Page,
  hendelse: 'paste' | 'dragover' | 'drop',
  { bilder = [], tekst = '', html = '' }: Utklipp,
  punkt = { x: 0, y: 0 },
) =>
  page.evaluate(
    async ({ hendelse, bilder, tekst, html, punkt }) => {
      const data = new DataTransfer();
      for (const { navn, type = 'image/png', farge = '#336699', storrelse } of bilder) {
        const [bredde, hoyde] = storrelse ?? [400, 200];
        const flate = new OffscreenCanvas(bredde, hoyde);
        const ctx = flate.getContext('2d') as OffscreenCanvasRenderingContext2D;
        ctx.fillStyle = farge;
        ctx.fillRect(0, 0, bredde, hoyde);
        const innhold = type.startsWith('image/') ? await flate.convertToBlob({ type }) : 'tekst';
        data.items.add(new File([innhold], navn, { type }));
      }
      if (tekst) data.setData('text/plain', tekst);
      if (html) data.setData('text/html', html);
      const felles = { bubbles: true, cancelable: true };
      (document.activeElement ?? document.body).dispatchEvent(
        hendelse === 'paste'
          ? new ClipboardEvent('paste', { clipboardData: data, ...felles })
          : new DragEvent(hendelse, {
              dataTransfer: data,
              clientX: punkt.x,
              clientY: punkt.y,
              ...felles,
            }),
      );
    },
    { hendelse, bilder, tekst, html, punkt },
  );

const limInn = (page: Page, utklipp: Utklipp) => send(page, 'paste', utklipp);
const skjermbilde: Utklipp = { bilder: [{ navn: 'image.png' }] };

const bilder = (page: Page) => page.locator('.dokument .tegning');
const valgt = (page: Page) => page.locator('.dokument .tegning[data-valgt]');
/** Blokkene i rekkefølge. Bilder vises som mål i kildepiksler. */
const oversikt = (page: Page) =>
  page
    .locator('.dokument > :is(p, figure)')
    .evaluateAll((blokker) =>
      blokker.map(
        (b) => b.querySelector('image')?.getAttribute('width') ?? b.textContent?.trim() ?? '',
      ),
    );
const midt = async (sted: Locator) => {
  const flate = await sted.boundingBox();
  if (!flate) throw new Error('Ikke synlig');
  return { ...flate, midtX: flate.x + flate.width / 2, midtY: flate.y + flate.height / 2 };
};

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.dokument')).toBeFocused();
});

/** To bilder med ulik bredde og tekst før, mellom og etter. */
async function toBilder(page: Page) {
  await page.keyboard.type('Først');
  await limInn(page, { bilder: [{ navn: 'image.png', storrelse: [400, 200] }] });
  await expect(valgt(page)).toHaveCount(1);
  await page.keyboard.type('Midten');
  await limInn(page, { bilder: [{ navn: 'image.png', storrelse: [300, 200] }] });
  await expect(bilder(page)).toHaveCount(2);
  await page.keyboard.type('Sist');
  expect(await oversikt(page)).toEqual(['Først', '400', 'Midten', '300', 'Sist']);
}

test.describe('hva som limes inn', () => {
  for (const [navn, utklipp, antall] of [
    ['skjermbilde', skjermbilde, 1],
    [
      'samme bilde i flere formater',
      { bilder: [{ navn: 'image.jpeg', type: 'image/jpeg' }, { navn: 'image.png' }] },
      1,
    ],
    [
      'bilde fra en nettside',
      { ...skjermbilde, html: '<img src="https://example.com/a.png" alt="Knapp">' },
      1,
    ],
    [
      'fil med navnet som tekst, slik Finder gjør',
      { bilder: [{ navn: 'Påmelding 1.png' }], tekst: 'Påmelding 1.png'.normalize('NFD') },
      1,
    ],
    [
      'to filer med navnene som tekst',
      { bilder: [{ navn: 'a.png' }, { navn: 'b.png' }], tekst: 'a.png\nb.png' },
      2,
    ],
    [
      'celler fra regneark, med bilde av dem',
      { ...skjermbilde, tekst: 'Navn\tAntall', html: '<p>Navn Antall</p>' },
      0,
    ],
  ] satisfies [string, Utklipp, number][]) {
    test(navn, async ({ page }) => {
      await limInn(page, utklipp);
      await expect(bilder(page)).toHaveCount(antall);
      if (antall === 0) await expect(page.locator('.dokument')).toContainText('Navn');
    });
  }

  test('neste skjermbilde kan limes inn også når dokumentet har mistet fokus', async ({ page }) => {
    await page.keyboard.type('Se her');
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await limInn(page, skjermbilde);
    await expect(valgt(page)).toHaveCount(1);
    await expect(page.locator('.dokument')).toBeFocused();
    await page.keyboard.type('Flytt knappen');
    expect(await oversikt(page)).toEqual(['Se her', '400', 'Flytt knappen']);
  });

  test('fremmed HTML kan ikke lage illustrasjoner', async ({ page }) => {
    await limInn(page, { html: '<figure data-illustrasjon="x"></figure><p>Tekst</p>' });
    await expect(page.locator('.dokument')).toContainText('Tekst');
    await expect(bilder(page)).toHaveCount(0);
  });
});

test('teksten under et bilde får eget avsnitt', async ({ page }) => {
  await page.keyboard.type('Over');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Under');
  await page.keyboard.press('Home');
  await limInn(page, skjermbilde);
  await expect(valgt(page)).toHaveCount(1);
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ny');
  expect(await oversikt(page)).toEqual(['Over', '400', 'Ny', 'Under']);
});

test('filvelgeren setter inn flere filer i valgt rekkefølge', async ({ page }) => {
  const png = async (bredde: number) =>
    Buffer.from(
      await page.evaluate(async (bredde) => {
        const flate = new OffscreenCanvas(bredde, 100);
        flate.getContext('2d')?.fillRect(0, 0, bredde, 100);
        return [...new Uint8Array(await (await flate.convertToBlob()).arrayBuffer())];
      }, bredde),
    );
  const velger = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Sett inn bilde' }).click();
  await (await velger).setFiles([
    { name: 'b.png', mimeType: 'image/png', buffer: await png(300) },
    { name: 'a.png', mimeType: 'image/png', buffer: await png(200) },
  ]);
  await expect(bilder(page)).toHaveCount(2);
  expect(await oversikt(page)).toEqual(['300', '200', '']);
});

test('forklarer hvilke filer som ikke ble satt inn, og setter inn resten', async ({ page }) => {
  await limInn(page, {
    bilder: [
      { navn: 'a.png' },
      { navn: 'notat.pdf', type: 'application/pdf' },
      { navn: 'liste.pdf', type: 'application/pdf' },
      { navn: 'b.png', storrelse: [300, 200] },
    ],
  });
  await expect(bilder(page)).toHaveCount(2);
  await expect(page.getByRole('alert')).toHaveText(
    '2 av 4 filer kom ikke med. «notat.pdf» og «liste.pdf» ble ikke satt inn. Filen er ikke et bilde i PNG-, JPEG- eller WebP-format.',
  );
  expect(await oversikt(page)).toEqual(['400', '300', '']);
});

test('et bilde med EXIF-rotasjon står rett vei på skjermen og i PDF-en', async ({ page }) => {
  // Lagret 400 × 200 med rødt øverst til venstre. Orientering 6 dreier det 90° med klokken, så det
  // skal vises 200 × 400 med rødt øverst til høyre.
  const jpeg = await page.evaluate(async () => {
    const flate = new OffscreenCanvas(400, 200);
    const ctx = flate.getContext('2d') as OffscreenCanvasRenderingContext2D;
    ctx.fillStyle = '#0000ff';
    ctx.fillRect(0, 0, 400, 200);
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 100, 100);
    const blob = await flate.convertToBlob({ type: 'image/jpeg', quality: 1 });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  const tiff = [
    0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0,
  ];
  const exif = [0xff, 0xe1, 0, tiff.length + 8, ...Buffer.from('Exif\0\0'), ...tiff];
  const velger = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Sett inn bilde' }).click();
  await (await velger).setFiles({
    name: 'mobil.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from([...jpeg.slice(0, 2), ...exif, ...jpeg.slice(2)]),
  });
  await expect(bilder(page).locator('image')).toHaveAttribute('width', '200');
  await expect(bilder(page).locator('image')).toHaveAttribute('height', '400');

  const erRod = ([r = 0, , b = 0]: number[]) => r > 200 && b < 60;
  const skjerm = await page.evaluate(
    async (png) => {
      const bilde = new Image();
      bilde.src = png;
      await bilde.decode();
      const flate = new OffscreenCanvas(bilde.width, bilde.height);
      const ctx = flate.getContext('2d') as OffscreenCanvasRenderingContext2D;
      ctx.drawImage(bilde, 0, 0);
      const farge = (x: number, y: number) => [
        ...ctx.getImageData(x * bilde.width, y * bilde.height, 1, 1).data,
      ];
      return { hoyre: farge(0.75, 0.12), venstre: farge(0.25, 0.12), nede: farge(0.75, 0.4) };
    },
    `data:image/png;base64,${(await bilder(page).screenshot()).toString('base64')}`,
  );
  expect([skjerm.hoyre, skjerm.venstre, skjerm.nede].map(erRod)).toEqual([true, false, false]);

  const nedlasting = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Eksporter' }).click();
  await page.getByRole('button', { name: 'Last ned PDF' }).click();
  const [side] = await lesPdf(new Uint8Array(await readFile(await (await nedlasting).path())));
  const bilde = side?.bilder[0];
  expect([bilde?.bredde, bilde?.hoyde]).toEqual([200, 400]);
  const kanaler = (bilde?.data.length ?? 0) / (200 * 400);
  const punkt = (x: number, y: number) => {
    const fra = (y * 200 + x) * kanaler;
    return [...(bilde?.data.slice(fra, fra + 3) ?? [])];
  };
  expect([punkt(150, 50), punkt(50, 50), punkt(150, 150)].map(erRod)).toEqual([true, false, false]);
});

test('filer som slippes, havner der streken viser', async ({ page }) => {
  await page.keyboard.type('En');
  await page.keyboard.press('Enter');
  await page.keyboard.type('To');
  const to = await midt(page.locator('.dokument > p').nth(1));
  // Slippes i margen, utenfor selve teksten.
  const punkt = { x: 5, y: to.y + 2 };
  await send(page, 'dragover', skjermbilde, punkt);
  const strek = await midt(page.locator('.slippmerke'));
  expect(Math.abs(strek.midtY - to.y)).toBeLessThan(8);
  await send(page, 'drop', skjermbilde, punkt);
  await expect(valgt(page)).toHaveCount(1);
  await expect(page.locator('.slippmerke')).toHaveCount(0);
  expect(await oversikt(page)).toEqual(['En', '400', 'To']);
});

test.describe('klippe, kopiere og flytte', () => {
  test('klipp ut og lim inn gir samme illustrasjon tilbake', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await toBilder(page);
    await bilder(page).first().click();
    await page.keyboard.press('ControlOrMeta+x');
    await expect(bilder(page)).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('ControlOrMeta+v');
    await expect(bilder(page)).toHaveCount(2);
    expect(await oversikt(page)).toEqual(['Først', 'Midten', '300', 'Sist', '400', '']);

    const utklipp = await page.evaluate(async () => {
      const [ting] = await navigator.clipboard.read();
      return Promise.all((ting?.types ?? []).map(async (t) => (await ting?.getType(t))?.text()));
    });
    expect(utklipp.join()).not.toMatch(/blob:|<img|bildeId/);
  });

  test('en illustrasjon kan limes inn i et annet dokument, men ikke i en annen fane', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await limInn(page, skjermbilde);
    await expect(valgt(page)).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+x');
    await expect(bilder(page)).toHaveCount(0);
    await page.keyboard.type('Første dokument');
    await expect(page.getByText('Lagret')).toBeVisible();

    const annen = await context.newPage();
    await annen.goto('/');
    await expect(annen.locator('.dokument')).toBeFocused();
    await annen.keyboard.press('ControlOrMeta+v');
    await expect(annen.getByRole('alert')).toContainText('fanen det ble kopiert fra');
    await annen.close();

    await page.getByRole('button', { name: 'Dokumenter' }).click();
    await page.getByRole('button', { name: 'Nytt dokument' }).click();
    await expect(page.locator('.dokument')).toHaveText('');
    await page.locator('.dokument').click();
    await page.keyboard.press('ControlOrMeta+v');
    await expect(valgt(page)).toHaveCount(1);
    // Bildet er tegnet fra originalen, og dokumentet lar seg lagre.
    await expect(page.getByText('Lagret')).toBeVisible();
    await page.reload();
    await expect(bilder(page)).toHaveCount(1);
  });

  test('et utvalg med tekst og bilde kan kopieres, og kopien kan endres for seg', async ({
    page,
  }) => {
    await toBilder(page);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('ControlOrMeta+c');
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ControlOrMeta+v');
    await expect(bilder(page)).toHaveCount(4);
    // Et dokument der to illustrasjoner har samme id, blir avvist av lagringen.
    await expect(page.getByText('Lagret')).toBeVisible();
    await bilder(page).last().click();
    await page.keyboard.press('Delete');
    await expect(bilder(page)).toHaveCount(3);
  });

  test('håndtaket flytter bildet, og ett trinn angrer det', async ({ page }) => {
    await toBilder(page);
    await bilder(page).nth(1).hover();
    const handtak = await midt(page.getByRole('button', { name: 'Flytt bilde 2' }));
    const forst = await midt(page.locator('.dokument > p').first());
    await page.mouse.move(handtak.midtX, handtak.midtY);
    await page.mouse.down();
    await page.mouse.move(handtak.midtX, forst.y + 40, { steps: 4 });
    await page.mouse.move(handtak.midtX, forst.y + 2, { steps: 4 });
    await expect(page.locator('.slippmerke')).toBeVisible();
    await page.mouse.up();
    expect(await oversikt(page)).toEqual(['300', 'Først', '400', 'Midten', 'Sist']);
    await page.keyboard.press('ControlOrMeta+z');
    expect(await oversikt(page)).toEqual(['Først', '400', 'Midten', '300', 'Sist']);
  });

  test('Escape avbryter flyttingen', async ({ page }) => {
    await toBilder(page);
    await bilder(page).nth(1).hover();
    const handtak = await midt(page.getByRole('button', { name: 'Flytt bilde 2' }));
    await page.mouse.move(handtak.midtX, handtak.midtY);
    await page.mouse.down();
    await page.mouse.move(handtak.midtX, 80, { steps: 4 });
    await expect(page.locator('.flyttespoke')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.flyttespoke, .slippmerke')).toHaveCount(0);
    await page.mouse.up();
    expect(await oversikt(page)).toEqual(['Først', '400', 'Midten', '300', 'Sist']);
  });

  test('håndtaket gir de samme valgene i en meny, med trykk og med tastatur', async ({ page }) => {
    await toBilder(page);
    await bilder(page).nth(1).hover();
    await page.getByRole('button', { name: 'Flytt bilde 2' }).click();
    await page.getByRole('menuitem', { name: 'Flytt opp' }).click();
    expect(await oversikt(page)).toEqual(['Først', '400', '300', 'Midten', 'Sist']);

    await page.getByRole('button', { name: 'Flytt bilde 1' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Flytt opp' })).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    expect(await oversikt(page)).toEqual(['Først', '300', 'Midten', 'Sist']);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(bilder(page)).toHaveCount(2);
  });

  test('Alt og piltaster flytter det valgte bildet', async ({ page }) => {
    await toBilder(page);
    await bilder(page).first().click();
    await page.keyboard.press('Alt+ArrowDown');
    await page.keyboard.press('Alt+ArrowDown');
    expect(await oversikt(page)).toEqual(['Først', 'Midten', '300', '400', 'Sist']);
    await page.keyboard.press('Alt+ArrowUp');
    expect(await oversikt(page)).toEqual(['Først', 'Midten', '400', '300', 'Sist']);
  });

  test('et klikk mellom to bilder og nederst på arket gir plass til tekst', async ({ page }) => {
    await limInn(page, { bilder: [{ navn: 'a.png' }, { navn: 'b.png' }] });
    await expect(bilder(page)).toHaveCount(2);
    await page.keyboard.press('Alt+ArrowDown');
    expect(await oversikt(page)).toEqual(['400', '', '400']);
    const siste = await midt(page.locator('.dokument'));
    await page.mouse.click(siste.midtX, siste.y + siste.height + 60);
    await page.keyboard.type('Nederst');
    expect(await oversikt(page)).toEqual(['400', '', '400', 'Nederst']);
  });
});
