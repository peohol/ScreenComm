import { expect, type Page, test } from '@playwright/test';
import { nyIllustrasjon } from '../dokument/lag';
import type { Blokk, Dokument, Illustrasjon, Objekt, Punkt } from '../dokument/skjema';
import type { Redaktor } from '../redigering/redaktor';
import { visTestdokument } from '../test/nettleser';
import { TESTBILDE, testdokument } from '../test/testdokument';

const avsnitt = (tekst: string): Blokk => ({
  type: 'tekst',
  stil: 'brodtekst',
  liste: null,
  innhold: [{ tekst }],
});

const dokument = (over: Partial<Illustrasjon> = {}): Dokument => ({
  ...testdokument,
  blokker: [
    avsnitt('Over bildet'),
    { ...nyIllustrasjon(TESTBILDE.id, TESTBILDE.storrelse), id: 'bilde', ...over },
    avsnitt('Under bildet'),
  ],
});

/** Åpner dokumentet med bildet valgt og et verktøy klart. */
async function apne(page: Page, verktoy: string | null, over: Partial<Illustrasjon> = {}) {
  await visTestdokument(page, dokument(over));
  await page.evaluate(async (verktoy) => {
    const { velgObjekt, velgVerktoy } = await import(
      /* @vite-ignore */ '/src/illustrasjon/handlinger.ts' as string
    );
    const { redaktor } = window as unknown as { redaktor: Redaktor };
    if (!verktoy) return;
    redaktor.utfor(velgObjekt('bilde', null));
    redaktor.utfor(velgVerktoy(verktoy));
    redaktor.visning?.focus();
  }, verktoy);
}

const bildet = (page: Page) =>
  page.evaluate(() => {
    const { redaktor } = window as unknown as { redaktor: Redaktor };
    const ill = redaktor.avledet.innhold.blokker.find((b) => b.type === 'illustrasjon');
    return ill as Illustrasjon;
  });
const objekter = async (page: Page): Promise<Objekt[]> => (await bildet(page)).objekter;
const siste = async (page: Page) => (await objekter(page)).at(-1) as Objekt;

/** Fra kildepiksler til skjermen. Nettleseren regner, så appens egen omregning prøves mot en fasit. */
const paaSkjermen = (page: Page, punkter: Punkt[]) =>
  page.evaluate((punkter) => {
    const matrise = document.querySelector<SVGSVGElement>('.tegning')?.getScreenCTM();
    return punkter.map(({ x, y }) => {
      const p = new DOMPoint(x, y).matrixTransform(matrise ?? undefined);
      return { x: p.x, y: p.y };
    });
  }, punkter);

async function dra(page: Page, kilde: [number, number][], slipp = true) {
  const [forste, ...resten] = await paaSkjermen(
    page,
    kilde.map(([x, y]) => ({ x, y })),
  );
  if (!forste) return;
  await page.mouse.move(forste.x, forste.y);
  await page.mouse.down();
  for (const p of resten) await page.mouse.move(p.x, p.y, { steps: 4 });
  if (slipp) await page.mouse.up();
}

const naer = (x: number, y: number, slingring: number) => ({
  x: expect.closeTo(x, slingring),
  y: expect.closeTo(y, slingring),
});

for (const { zoom, tetthet } of [
  { zoom: 1, tetthet: 1 },
  { zoom: 0.5, tetthet: 2 },
  { zoom: 3, tetthet: 1.5 },
]) {
  test.describe(`zoom ${zoom} og pikseltetthet ${tetthet}`, () => {
    test.use({ deviceScaleFactor: tetthet, viewport: { width: 1400, height: 900 } });

    test('streken treffer punktet pekeren viser, og spissen kan flyttes', async ({ page }) => {
      const beskjaering = { x: 200, y: 100, bredde: 1200, hoyde: 700 };
      await apne(page, 'pil', { beskjaering });
      await page.addStyleTag({
        content: `.bunke{transform:scale(${zoom});transform-origin:0 0;--visningszoom:${zoom}}`,
      });
      await dra(page, [
        [300, 200],
        [450, 330],
      ]);
      // Én skjermpiksel er omtrent 1200 / 641 kildepiksler, delt på zoomen.
      const pil = await siste(page);
      if (pil.type !== 'linje') throw new Error('Mangler pil');
      const slingring = 1200 / 641 / zoom + 0.02;
      const avvik = (p: Punkt, x: number, y: number) => Math.hypot(p.x - x, p.y - y);
      expect(avvik(pil.fra, 300, 200)).toBeLessThan(slingring);
      expect(avvik(pil.til, 450, 330)).toBeLessThan(slingring);

      // Spissen er tegnet nøyaktig der dokumentet sier.
      const [spiss] = await paaSkjermen(page, [pil.til]);
      const haandtak = await page.locator('[data-haandtak="til"]').boundingBox();
      expect((haandtak?.x ?? 0) + (haandtak?.width ?? 0) / 2).toBeCloseTo(spiss?.x ?? 0, 0);
      expect(haandtak?.width).toBeCloseTo(24, 0);

      await dra(page, [
        [pil.til.x, pil.til.y],
        [500, 250],
      ]);
      const flyttet = await siste(page);
      if (flyttet.type !== 'linje') throw new Error('Mangler pil');
      expect(avvik(flyttet.til, 500, 250)).toBeLessThan(2 * slingring);
      expect(flyttet.fra).toEqual(pil.fra);
    });
  });
}

test('ett drag er ett angretrinn, og et avbrutt drag etterlater ingenting', async ({ page }) => {
  await apne(page, 'rektangel');
  await dra(
    page,
    [
      [200, 200],
      [600, 400],
    ],
    false,
  );
  await expect(page.locator('.tegning path')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.tegning path')).toHaveCount(0);
  await page.mouse.move(900, 500);
  await page.mouse.up();
  expect(await objekter(page)).toEqual([]);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await objekter(page)).toEqual([]);

  await dra(page, [
    [200, 200],
    [600, 400],
  ]);
  await dra(page, [
    [700, 200],
    [1000, 400],
  ]);
  expect(await objekter(page)).toHaveLength(2);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await objekter(page)).toHaveLength(1);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await objekter(page)).toHaveLength(0);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await objekter(page)).toHaveLength(1);
});

test('Shift låser proporsjoner mens det dras, også når den slippes underveis', async ({ page }) => {
  await apne(page, 'rektangel');
  await page.keyboard.down('Shift');
  await dra(
    page,
    [
      [200, 200],
      [600, 300],
    ],
    false,
  );
  await page.mouse.up();
  const kvadrat = await siste(page);
  if (kvadrat.type !== 'rektangel') throw new Error('Mangler rektangel');
  expect(kvadrat.rekt.bredde).toBeCloseTo(kvadrat.rekt.hoyde, 5);
  await page.keyboard.up('Shift');

  await page.keyboard.down('Shift');
  await dra(
    page,
    [
      [800, 200],
      [1200, 300],
    ],
    false,
  );
  await page.keyboard.up('Shift');
  await page.mouse.up();
  const fri = await siste(page);
  if (fri.type !== 'rektangel') throw new Error('Mangler rektangel');
  expect(fri.rekt.bredde / fri.rekt.hoyde).toBeCloseTo(4, 0);
});

test('pek, skriv og fortsett under bildet uten å gripe til verktøylinjen', async ({ page }) => {
  await apne(page, 'tekstboks-peker');
  await dra(page, [
    [1000, 500],
    [700, 300],
  ]);
  await page.keyboard.type('Flytt');
  await page.keyboard.press('Enter');
  await page.keyboard.type('hit');
  const boks = await siste(page);
  if (boks.type !== 'tekstboks') throw new Error('Mangler boks');
  expect(boks.tekst).toBe('Flytt\nhit');
  expect(boks.pekere[0]?.maal).toEqual(naer(1000, 500, -1));

  // Tastene i feltet gjelder teksten, ikke markeringen.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Delete');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('Ny tekst');
  const endret = await siste(page);
  expect(endret).toMatchObject({ tekst: 'Ny tekst', pekere: boks.pekere });

  await page.keyboard.press('Escape');
  await page.keyboard.type('Videre');
  await expect(page.locator('.dokument > figure + p').first()).toHaveText('Videre');
});

test('spissen står fast når boksen flyttes, og skjules bare når målet er i boksen', async ({
  page,
}) => {
  await apne(page, 'tekstboks-peker');
  await dra(page, [
    [1000, 500],
    [700, 300],
  ]);
  await page.keyboard.type('Knapp');
  await page.keyboard.press('Escape');
  const for_ = await siste(page);
  if (for_.type !== 'tekstboks') throw new Error('Mangler boks');
  const midt: [number, number] = [
    for_.rekt.x + for_.rekt.bredde / 2,
    for_.rekt.y + for_.rekt.hoyde / 2,
  ];
  // Boksen, streken og pilspissen.
  await expect(page.locator('.tegning path')).toHaveCount(3);
  // Boksen er fortsatt valgt, så draget flytter den.
  await dra(page, [midt, [1000, 500]]);
  const over = await siste(page);
  expect(over).toMatchObject({ pekere: for_.pekere });
  await expect(page.locator('.tegning path')).toHaveCount(1);
  await dra(page, [
    [1000, 500],
    [400, 700],
  ]);
  expect(await siste(page)).toMatchObject({ pekere: for_.pekere });
  await expect(page.locator('.tegning path')).toHaveCount(3);

  // Plusstegnet på boksen gir en peker til. Den kan slettes alene.
  const ny = await page.locator('[data-art="ny"]').boundingBox();
  if (!ny) throw new Error('Mangler håndtak');
  await page.mouse.move(ny.x + ny.width / 2, ny.y + ny.height / 2);
  await page.mouse.down();
  const [maal] = await paaSkjermen(page, [{ x: 900, y: 800 }]);
  await page.mouse.move(maal?.x ?? 0, maal?.y ?? 0, { steps: 4 });
  await page.mouse.up();
  const med = await siste(page);
  if (med.type !== 'tekstboks') throw new Error('Mangler boks');
  expect(med.pekere).toHaveLength(2);
  expect(med.pekere[1]?.maal).toEqual(naer(900, 800, -1));
  await page.keyboard.press('ArrowRight');
  expect(await siste(page)).toMatchObject({
    rekt: med.rekt,
    pekere: [med.pekere[0], { maal: { x: (med.pekere[1]?.maal.x ?? 0) + 1 } }],
  });
  await page.keyboard.press('Delete');
  expect(await siste(page)).toMatchObject({ pekere: for_.pekere });
});

test('skrivefeltet bryter linjene som den ferdige teksten', async ({ page }) => {
  await apne(page, 'tekstboks');
  const tekster = [
    'Knappen «Meld på» er for liten på mobil – og den flytter seg når feltet får fokus.',
    'Se på e-post-feltet: hvorfor står det 12.30-14.00, og ikke kl. 12.30–14.00?',
    'https://example.com/en/veldig/lang/adresse?med=parametre&og=mer AVATAR, To, Vi.',
    'Ferdig ✓ og bra 👍 her:\tnavn\te-post\ttelefon ✓ men ikke\tadressen 🎉 under',
  ];
  for (const [i, bredde] of [300, 420, 555].entries()) {
    await dra(page, [
      [100, 60 + i * 260],
      [100 + bredde, 100 + i * 260],
    ]);
    for (const tekst of tekster) {
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.insertText(tekst);
      // Høyden på boksen kommer fra tekstmålingen. Bryter feltet annerledes, passer den ikke.
      const { innhold, linje } = await page.locator('.tekstfelt').evaluate((e) => {
        const felt = e as HTMLTextAreaElement;
        const hoyde = felt.style.height;
        felt.style.height = '0';
        const innhold = felt.scrollHeight;
        felt.style.height = hoyde;
        return {
          innhold: innhold - felt.clientHeight,
          linje: Number.parseFloat(getComputedStyle(felt).lineHeight),
        };
      });
      expect(Math.abs(innhold), `${tekst} på ${bredde}`).toBeLessThan(linje / 2);
    }
    // Først ut av teksten, så bort fra boksen.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  }
});

test('alt kan gjøres fra tastaturet', async ({ page }) => {
  await apne(page, 'velg', {
    objekter: [
      { ...(testdokument.blokker[2] as Illustrasjon).objekter[0], id: 'pil' } as Objekt,
      { type: 'sladd', id: 'sladd', rekt: { x: 100, y: 100, bredde: 300, hoyde: 80 } },
    ],
  });
  // Først håndtaket som flytter hele bildet, så markeringene.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Pil', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  expect((await objekter(page))[0]).toMatchObject({
    fra: { x: 601, y: 710 },
    til: { x: 1001, y: 510 },
  });
  // Tab går videre til endepunktene, som flyttes hver for seg.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Slutt' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  expect((await objekter(page))[0]).toMatchObject({
    fra: { x: 601, y: 710 },
    til: { x: 1001, y: 509 },
  });
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('ControlOrMeta+d');
  expect(await objekter(page)).toHaveLength(3);
  await page.keyboard.press('Delete');
  expect(await objekter(page)).toHaveLength(2);
  // Fokus er ikke borte, så angring virker rett etterpå.
  await page.keyboard.press('ControlOrMeta+z');
  expect(await objekter(page)).toHaveLength(3);
});

test('et klikk velger markeringen, og ett til åpner teksten', async ({ page }) => {
  const [, boks] = (testdokument.blokker[2] as Illustrasjon).objekter;
  await apne(page, null, { objekter: [boks as Objekt] });
  await expect(page.locator('.haandtak')).toHaveCount(0);
  const klikk = async (x: number, y: number) => {
    const [p] = await paaSkjermen(page, [{ x, y }]);
    await page.mouse.click(p?.x ?? 0, p?.y ?? 0);
  };
  await klikk(1850, 360);
  await expect(page.locator('[data-art="maal"]')).toHaveCount(1);
  await klikk(1850, 360);
  await expect(page.locator('.tekstfelt')).toBeFocused();
  // Klikk i teksten går tilbake til skriving, og håndtakene forsvinner.
  await page.locator('.dokument > p').first().click();
  await expect(page.locator('.haandtak')).toHaveCount(0);
  expect(await objekter(page)).toEqual([boks]);
});

test.describe('berøring', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 900, height: 800 } });

  test('en finger tegner uten å rulle, og to fingre avbryter', async ({ page }) => {
    await apne(page, 'rektangel');
    const cdp = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Punkt[]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const [a, b, c] = await paaSkjermen(page, [
      { x: 300, y: 200 },
      { x: 600, y: 500 },
      { x: 800, y: 800 },
    ]);
    if (!a || !b || !c) throw new Error('Mangler punkter');
    const rulling = () => page.evaluate(() => [scrollX, scrollY]);
    const start = await rulling();
    await send('touchStart', [a]);
    await send('touchMove', [b]);
    await send('touchMove', [c]);
    await send('touchEnd', []);
    const rektangel = await siste(page);
    if (rektangel?.type !== 'rektangel') throw new Error('Mangler rektangel');
    expect(Math.abs(rektangel.rekt.bredde - 500)).toBeLessThan(6);
    expect(await rulling()).toEqual(start);
    // Klikkflaten er stor nok for en finger.
    expect((await page.locator('.haandtak').first().boundingBox())?.width).toBeGreaterThan(40);

    await page.keyboard.press('Escape');
    await send('touchStart', [{ x: a.x + 20, y: a.y + 60 }]);
    await send('touchMove', [{ x: b.x, y: b.y }]);
    await send('touchStart', [{ x: b.x, y: b.y }, c]);
    await send('touchEnd', []);
    expect(await objekter(page)).toHaveLength(1);
  });
});
