import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { strToU8, unzipSync, zipSync } from 'fflate';

const sha256 = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

/** Ensfarget eller støyende PNG, laget her for ikke å legge bildefiler i repoet. */
function png(bredde: number, hoyde: number, verdi: (i: number) => number): Buffer {
  const del = (type: string, data: Buffer) => {
    const kropp = Buffer.concat([Buffer.from(type), data]);
    const ut = Buffer.alloc(kropp.length + 8);
    ut.writeUInt32BE(data.length, 0);
    kropp.copy(ut, 4);
    ut.writeUInt32BE(crc32(kropp), kropp.length + 4);
    return ut;
  };
  const hode = Buffer.alloc(13);
  hode.writeUInt32BE(bredde, 0);
  hode.writeUInt32BE(hoyde, 4);
  hode.set([8, 0], 8); // 8 bit gråtoner
  const linje = bredde + 1;
  const piksler = Uint8Array.from({ length: linje * hoyde }, (_, i) => (i % linje ? verdi(i) : 0));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    del('IHDR', hode),
    del('IDAT', deflateSync(piksler)),
    del('IEND', Buffer.alloc(0)),
  ]);
}

/** En arbeidsfil bygget uavhengig av appens egen kode. */
function arbeidsfil(tittel: string, bilde: Buffer, storrelse: { bredde: number; hoyde: number }) {
  const bildeId = sha256(bilde);
  const tid = '2026-01-02T03:04:05.000Z';
  const dokument = {
    format: 1,
    id: 'original',
    revisjon: 3,
    tittel,
    opprettet: tid,
    endret: tid,
    retning: 'staende',
    blokker: [
      { type: 'tekst', stil: 'brodtekst', liste: null, innhold: [{ tekst: 'Blåbær' }] },
      {
        type: 'illustrasjon',
        id: 'i',
        bildeId,
        kildestorrelse: storrelse,
        beskjaering: { x: 0, y: 0, ...storrelse },
        visningsbredde: null,
        objekter: [],
        kommentarer: [{ id: 'k', punkt: { x: 3, y: 4 }, tekst: 'Flytt knappen', farge: '#d8127d' }],
      },
    ],
  };
  const json = strToU8(JSON.stringify(dokument));
  const liste = { app: 'ScreenComm', arkiv: 1, dokument: sha256(json) };
  const zip = zipSync({
    'arbeidsfil.json': strToU8(JSON.stringify(liste)),
    'dokument.json': json,
    [`bilder/${bildeId}`]: new Uint8Array(bilde),
  });
  const fil = {
    name: 'prove.screencomm',
    mimeType: 'application/zip',
    buffer: Buffer.from(zip),
  };
  return { fil, dokument, bildeId };
}

const LITE = { bredde: 40, hoyde: 30 };
const liten = png(40, 30, () => 200);

const tittel = (side: Page) => side.getByLabel('Tittel');
const apneMeny = (side: Page) => side.getByRole('button', { name: 'Dokumenter' }).click();
const lagret = (side: Page) => expect(side.getByText('Lagret', { exact: true })).toBeVisible();
const importer = async (side: Page, fil: { name: string; mimeType: string; buffer: Buffer }) => {
  await side.locator('input[type=file]').setInputFiles(fil);
};

async function lastNed(side: Page, start: () => Promise<void>) {
  const [nedlasting] = await Promise.all([side.waitForEvent('download'), start()]);
  const data = await readFile(await nedlasting.path());
  return { navn: nedlasting.suggestedFilename(), data };
}

async function nyProfil(nettleser: Browser): Promise<Page> {
  const side = await (await nettleser.newContext()).newPage();
  await side.goto('/');
  return side;
}

test.beforeEach(({ page }) => page.goto('/'));

test('lagrer av seg selv og åpner samme dokument ved retur', async ({ page, context }) => {
  await tittel(page).fill('Innlogging på mobil');
  await lagret(page);
  await page.reload();
  await expect(tittel(page)).toHaveValue('Innlogging på mobil');
  await page.close();
  const ny = await context.newPage();
  await ny.goto('/');
  await expect(tittel(ny)).toHaveValue('Innlogging på mobil');
});

test('arbeidsfilen gir alt tilbake i en tom profil', async ({ page, browser }) => {
  const { fil, dokument, bildeId } = arbeidsfil('Blåbær: øvelse', liten, LITE);
  await importer(page, fil);
  await expect(tittel(page)).toHaveValue('Blåbær: øvelse');
  await lagret(page);

  const lagArbeidsfil = async (side: Page) => {
    await apneMeny(side);
    return lastNed(side, () => side.getByRole('button', { name: 'Lagre arbeidsfil' }).click());
  };
  const forste = await lagArbeidsfil(page);
  expect(forste.navn).toBe('Blåbær øvelse.screencomm');

  const ren = await nyProfil(browser);
  await importer(ren, { ...fil, buffer: forste.data });
  await lagret(ren);
  const andre = unzipSync(new Uint8Array((await lagArbeidsfil(ren)).data));
  const tilbake = JSON.parse(Buffer.from(andre['dokument.json'] ?? []).toString());
  expect(tilbake.blokker).toEqual(dokument.blokker);
  expect(Buffer.from(andre[`bilder/${bildeId}`] ?? []).equals(liten)).toBe(true);
});

test('skadde og fremmede filer avvises uten å røre dokumentet', async ({ page }) => {
  await tittel(page).fill('Mitt');
  const { fil } = arbeidsfil('Skadet', liten.subarray(0, 60), LITE);
  await importer(page, fil);
  await expect(page.getByRole('alert')).toContainText('skadet');
  await importer(page, { ...fil, buffer: liten });
  await expect(page.getByRole('alert')).toContainText('ikke en arbeidsfil');
  await expect(tittel(page)).toHaveValue('Mitt');
  await lagret(page);
});

test('to faner: endringer følger med, og samtidige endringer beholdes begge', async ({
  page,
  context,
}) => {
  await tittel(page).fill('Felles');
  await lagret(page);
  const annen = await context.newPage();
  await annen.goto('/');
  await tittel(annen).fill('Fra annen fane');
  await expect(tittel(page)).toHaveValue('Fra annen fane');

  // Denne fanen får ikke lagret før den andre er ferdig.
  await page.evaluate(() => {
    const vent = window.setTimeout;
    window.setTimeout = ((f: () => void, ms = 0) =>
      vent(f, ms + 2_000)) as unknown as typeof window.setTimeout;
  });
  await tittel(page).fill('Min versjon');
  await tittel(annen).fill('Deres versjon');
  await expect(page.getByRole('alert')).toContainText('endret i en annen fane');
  await page.getByRole('button', { name: 'Behold begge' }).click();
  await expect(tittel(page)).toHaveValue('Min versjon (kopi)');
  await lagret(page);
  await apneMeny(page);
  const liste = page.getByRole('list', { name: 'Lagrede dokumenter' });
  await expect(liste.getByRole('listitem')).toHaveCount(2);
  await expect(liste).toContainText('Deres versjon');
});

test('sletting kan angres, og papirkurven kan tømmes', async ({ page }) => {
  await tittel(page).fill('Til kurven');
  await lagret(page);
  await apneMeny(page);
  await page.getByRole('button', { name: 'Slett «Til kurven»' }).click();
  await expect(tittel(page)).toHaveValue('');
  await page.getByRole('button', { name: 'Angre' }).click();
  await page.getByRole('button', { name: 'Slett «Til kurven»' }).click();
  await page.keyboard.press('Escape');
  await apneMeny(page);
  await page.getByText('Papirkurv (1)').click();
  await page.getByRole('button', { name: 'Slett for godt' }).click();
  await page.getByRole('button', { name: 'Kan ikke angres. Slett?' }).click();
  await expect(page.getByText('Papirkurv')).toHaveCount(0);
});

test('full kvote: arbeidet blir stående og kan lastes ned', async ({ browser, baseURL }) => {
  const kontekst = await browser.newContext();
  const page = await kontekst.newPage();
  // Settes før første lagring, fordi Chromium husker ledig plass en stund etterpå.
  const cdp = await kontekst.newCDPSession(page);
  const origin = new URL(baseURL ?? '').origin;
  await cdp.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 200_000 });
  await page.goto('/');

  let tall = 1;
  const stoy = png(1200, 900, () => {
    tall = (tall * 48_271) % 2_147_483_647;
    return tall & 255;
  });
  await importer(page, arbeidsfil('Stort bilde', stoy, { bredde: 1200, hoyde: 900 }).fil);
  const varsel = page.getByRole('alert');
  await expect(varsel).toContainText('ikke mer lagringsplass');
  await expect(page.getByText('Ikke lagret', { exact: true })).toBeVisible();
  await expect(tittel(page)).toHaveValue('Stort bilde');
  const { data } = await lastNed(page, () =>
    varsel.getByRole('button', { name: 'Last ned arbeidsfil' }).click(),
  );

  // Bytte stoppes, så det ulagrede ikke forsvinner.
  await apneMeny(page);
  await page.getByRole('button', { name: 'Nytt dokument' }).click();
  await expect(varsel).toContainText('Dokumentet er ikke lagret');
  await expect(tittel(page)).toHaveValue('Stort bilde');
  await varsel.getByRole('button', { name: 'Lukk' }).click();

  await cdp.send('Storage.overrideQuotaForOrigin', { origin });
  await varsel.getByRole('button', { name: 'Prøv igjen' }).click();
  await lagret(page);
  await expect(varsel).toHaveCount(0);

  const ren = await nyProfil(browser);
  await importer(ren, { name: 'x.screencomm', mimeType: '', buffer: data });
  await expect(tittel(ren)).toHaveValue('Stort bilde');
  await lagret(ren);
});

test('uten lokal lagring kan appen fortsatt brukes, og arbeidsfilen lastes ned', async ({
  browser,
}) => {
  const side = await (await browser.newContext()).newPage();
  await side.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('sperret', 'SecurityError');
    };
  });
  await side.goto('/');
  const varsel = side.getByRole('alert');
  await expect(varsel).toContainText('lar ikke appen lagre');
  await importer(side, arbeidsfil('Bare her', liten, LITE).fil);
  await expect(tittel(side)).toHaveValue('Bare her');
  const { navn } = await lastNed(side, () =>
    varsel.getByRole('button', { name: 'Last ned arbeidsfil' }).click(),
  );
  expect(navn).toBe('Bare her.screencomm');
});
