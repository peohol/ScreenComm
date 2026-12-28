import { expect, type Page, test } from '@playwright/test';
import { limInnBilde } from '../src/test/nettleser';
import { limInn } from './utklipp';

const dokument = (page: Page) => page.locator('.dokument');
const knapp = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const valg = (page: Page, navn: string) =>
  page.getByRole('menu').getByRole('menuitem', { name: navn });
const utvalg = (page: Page) => page.evaluate(() => getSelection()?.toString());
/** Blokkene slik de lagres, med formateringen som HTML. */
const innhold = (page: Page) =>
  dokument(page).evaluate((d) =>
    [...d.querySelectorAll(':scope > :is(p, h1, h2, h3, pre)')].map((b) => {
      const kopi = b.cloneNode(true) as HTMLElement;
      for (const e of kopi.querySelectorAll('.ProseMirror-trailingBreak, .ProseMirror-widget')) {
        e.remove();
      }
      return kopi.innerHTML;
    }),
  );

const start = async (page: Page) => {
  await page.goto('/');
  await expect(dokument(page)).toBeFocused();
};

test.describe('skrivebord', () => {
  test.beforeEach(({ page }) => start(page));

  test('tomt ark har markør og en oppfordring som forsvinner', async ({ page }) => {
    const oppfordring = page.locator('.oppfordring');
    await expect(oppfordring).toBeVisible();
    await page.keyboard.type('a');
    await expect(oppfordring).toBeHidden();
  });

  test('formatering med mus og tastatur beholder utvalg og fokus', async ({ page }) => {
    await page.keyboard.type('Knappen er rød');
    await page.keyboard.press('Shift+Control+ArrowLeft');
    for (const navn of ['Fet', 'Kursiv', 'Gjennomstreking']) {
      await knapp(page, navn).click();
      await expect(knapp(page, navn)).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(dokument(page)).toBeFocused();
    expect(await utvalg(page)).toBe('rød');
    await expect(dokument(page).locator('strong')).toHaveText('rød');

    await page.keyboard.press('Control+b');
    await expect(dokument(page).locator('strong')).toHaveCount(0);

    await knapp(page, 'Velg utheving').click();
    await page.getByRole('menuitemradio', { name: 'Gul' }).click();
    await expect(dokument(page).locator('mark')).toHaveText('rød');
    expect(await utvalg(page)).toBe('rød');

    await knapp(page, 'Fjern formatering').click();
    expect(await innhold(page)).toEqual(['Knappen er rød']);
    await page.keyboard.press('Control+z');
    await expect(dokument(page).locator('mark')).toHaveText('rød');
  });

  test('hele stilmenyen kan brukes fra tastaturet', async ({ page }) => {
    await page.keyboard.type('Tittel');
    const stil = knapp(page, /^Avsnittsstil/);
    await stil.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(dokument(page).locator('h1')).toHaveText('Tittel');
  });

  test('en nummerert liste teller videre forbi et skjermbilde', async ({ page }) => {
    await page.keyboard.type('1. Første');
    await limInnBilde(page, 300, 150);
    await expect(page.locator('.tegning')).toHaveCount(1);
    await page.keyboard.type('Andre');
    const punkter = dokument(page).locator('[data-liste]');
    await expect(punkter).toHaveText(['Første', 'Andre']);
    expect(
      await punkter.evaluateAll((p) => p.map((e) => (e as HTMLElement).dataset.merke)),
    ).toEqual(['1.', '2.']);
  });

  test('skrivevisning og ark viser samme innhold og holder stedet i ro', async ({ page }) => {
    for (let i = 1; i <= 45; i++) {
      await page.keyboard.type(`Linje ${i}`);
      await page.keyboard.press('Enter');
    }
    await page.keyboard.type('Her er jeg');
    await expect(page.locator('.ark')).toHaveCount(2);
    const foer = await innhold(page);
    const her = dokument(page).getByText('Her er jeg');
    const topp = async () => (await her.boundingBox())?.y ?? Number.NaN;
    const y = await topp();

    await knapp(page, /^Visning/).click();
    await page.getByRole('menuitemcheckbox', { name: 'Sammenhengende' }).click();
    await expect(page.locator('.ark')).toHaveCount(0);
    expect(await innhold(page)).toEqual(foer);
    expect(Math.abs((await topp()) - y)).toBeLessThan(2);

    await knapp(page, 'Zoom inn').click();
    expect(Math.abs((await topp()) - y)).toBeLessThan(2);
    await expect(dokument(page)).toBeFocused();
  });

  test('sideskift og liggende side kan settes inn og fjernes', async ({ page }) => {
    await page.keyboard.type('En');
    await page.keyboard.press('Control+Enter');
    await page.keyboard.type('To');
    await expect(page.locator('.ark')).toHaveCount(2);
    await knapp(page, 'Side').click();
    await page.getByRole('menuitemcheckbox', { name: 'Liggende ark' }).click();
    const bredder = () =>
      page.locator('.ark').evaluateAll((a) => a.map((e) => (e as HTMLElement).offsetWidth));
    const [staende = 0, liggende = 0] = await bredder();
    expect(liggende / staende).toBeCloseTo(Math.SQRT2, 1);

    // Merket henger under et sideskift som ikke tar plass selv.
    const { x, y } = await dokument(page)
      .locator('hr')
      .evaluate((hr) => {
        hr.scrollIntoView({ block: 'center' });
        const { left, width, top } = hr.getBoundingClientRect();
        return { x: left + width / 2, y: top + 12 };
      });
    await page.mouse.click(x, y, { button: 'right' });
    await page.getByRole('menuitem', { name: 'Fjern sideskift' }).click();
    await expect(page.locator('.ark')).toHaveCount(1);
    expect(await innhold(page)).toEqual(['En', 'To']);
  });

  test('valgt bilde bytter ut tekstverktøyene, og høyreklikk gir de samme valgene', async ({
    page,
  }) => {
    await page.keyboard.type('Før');
    await limInnBilde(page, 300, 150);
    const bildeverktoy = page.getByRole('toolbar', { name: 'Markeringer' });
    await expect(bildeverktoy).toBeVisible();
    await page.locator('.tegning').click({ button: 'right' });
    await expect(valg(page, 'Slett bilde')).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(bildeverktoy).toBeVisible();
    await page.keyboard.type('Tekst');
    await expect(page.getByRole('toolbar', { name: 'Tekst' })).toBeVisible();

    await page.locator('.tegning').click({ button: 'right' });
    for (const navn of ['Kopier', 'Flytt ned', 'Slett bilde']) {
      await expect(valg(page, navn)).toBeVisible();
    }
    await valg(page, 'Slett bilde').click();
    await expect(page.locator('.tegning')).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(page.locator('.tegning')).toHaveCount(1);
  });

  test('menytasten åpner menyen for merket tekst og gir fokus tilbake', async ({ page }) => {
    await page.keyboard.type('Merk dette');
    await page.keyboard.press('Shift+Control+ArrowLeft');
    await page.keyboard.press('Shift+F10');
    await expect(valg(page, 'Klipp ut')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toBeHidden();
    await expect(dokument(page)).toBeFocused();
    expect(await utvalg(page)).toBe('dette');
  });

  test.describe('innliming', () => {
    test('beholder støttet formatering og henter ingenting utenfra', async ({ page }) => {
      const kall: string[] = [];
      page.on('request', (r) => {
        if (!r.url().startsWith('http://localhost') && !/^(blob|data):/.test(r.url())) {
          kall.push(r.url());
        }
      });
      await limInn(page, {
        html: `<b style="font-weight:normal" id="docs-internal-guid-1"><h2>Funn</h2><p><span
          style="font-weight:700">Fet</span> og <i>skrå</i></p></b>
          <ul>
            <li>Ytre<ul><li>Indre</li></ul></li>
          </ul>
          <p><img src="https://example.com/spor.png">Etter<script>window.x=1</script></p>`,
      });
      expect(await innhold(page)).toEqual([
        'Funn',
        '<strong>Fet</strong> og <em>skrå</em>',
        'Ytre',
        'Indre',
        'Etter',
      ]);
      await expect(dokument(page).locator('h2')).toHaveText('Funn');
      await expect(dokument(page).locator('[data-liste]').nth(1)).toHaveAttribute('data-niva', '1');
      expect(await page.evaluate(() => 'x' in window)).toBe(false);
      expect(kall).toEqual([]);
    });

    test('tabeller blir lesbare rader', async ({ page }) => {
      await limInn(page, {
        html: '<table><tr><td>Navn</td><td>Antall</td></tr><tr><td>Knapp</td><td>3</td></tr></table>',
      });
      expect(await innhold(page)).toEqual(['Navn | Antall', 'Knapp | 3']);
    });

    test('ugyldig farge tas ikke med, og dokumentet lagres', async ({ page }) => {
      await limInn(page, {
        html: '<p><span data-farge="red;x">a</span><span data-farge="#b3261e">b</span></p>',
      });
      await expect(dokument(page)).toHaveText('ab');
      await expect(dokument(page).locator('[data-farge]')).toHaveCount(1);
      await expect(page.getByText('Lagret', { exact: true })).toBeVisible();
    });

    test('kode beholder linjer og tabulatorer, også etter ny lasting', async ({ page }) => {
      await page.keyboard.type('``` ');
      await expect(dokument(page).locator('pre')).toHaveCount(1);
      await limInn(page, { tekst: 'if (a) {\n\tb();\n\n}' });
      const kode = async () => (await dokument(page).locator('pre').allInnerTexts()).join('\n');
      expect(await kode()).toContain('\tb();');
      await expect(page.getByText('Lagret', { exact: true })).toBeVisible();
      const foer = await kode();
      await page.reload();
      await expect(dokument(page)).toContainText('b();');
      expect(await kode()).toBe(foer);
    });

    test('en kopiert nummerert liste teller videre forbi et bilde', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.keyboard.type('1. En');
      await limInnBilde(page, 300, 150);
      await expect(page.locator('.tegning')).toHaveCount(1);
      await page.keyboard.type('To');
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Control+c');
      const html = await page.evaluate(async () => {
        const [del] = await navigator.clipboard.read();
        return (await del?.getType('text/html'))?.text() ?? '';
      });
      expect(html).toMatch(/<ol[^>]*><li[^>]*>En<\/li><\/ol>.*<ol start="2"><li[^>]*>To/s);
    });

    test('innliming fra menyen havner aldri i et annet utvalg', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.evaluate(() => {
        const les = navigator.clipboard.read.bind(navigator.clipboard);
        navigator.clipboard.read = async () => {
          await new Promise((klar) => Object.assign(window, { slipp: klar }));
          return les();
        };
        return navigator.clipboard.writeText('LIMT');
      });
      const limInnFraMeny = async () => {
        await page.keyboard.press('Shift+Control+ArrowLeft');
        await page.keyboard.press('Shift+F10');
        await valg(page, 'Lim inn').click();
      };
      const slipp = () => page.evaluate(() => (window as unknown as { slipp(): void }).slipp());

      await page.keyboard.type('En to');
      await limInnFraMeny();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.type('!');
      await slipp();
      await expect(page.getByText('Ikke limt inn')).toBeVisible();
      expect(await innhold(page)).toEqual(['En to!']);

      await limInnFraMeny();
      await slipp();
      await expect(dokument(page)).toContainText('LIMT');
    });

    test('en kopiert liste er en ekte liste for andre programmer', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.keyboard.type('- En');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      await page.keyboard.type('Under');
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Control+c');
      const [html, tekst] = await page.evaluate(async () => {
        const [del] = await navigator.clipboard.read();
        const les = async (type: string) => (await del?.getType(type))?.text() ?? '';
        return [await les('text/html'), await les('text/plain')];
      });
      expect(html).toMatch(/<ul[^>]*><li[^>]*>.*En.*<ul>.*Under.*<\/ul><\/ul>/);
      expect(tekst).toBe('- En\n  - Under');

      await page.keyboard.press('Control+End');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Control+v');
      expect(
        await dokument(page)
          .locator('[data-liste]')
          .evaluateAll((p) => p.map((e) => (e as HTMLElement).dataset.niva)),
      ).toHaveLength(4);
    });
  });
});

test.describe('smal skjerm', () => {
  test.use({ viewport: { width: 390, height: 760 }, hasTouch: true });
  test.beforeEach(({ page }) => start(page));

  const ingenSidelengsRulling = async (page: Page) =>
    expect(
      await page.evaluate(() =>
        ['html', '.skrivebord'].map((v) => {
          const e = document.querySelector(v);
          return e ? e.scrollWidth - e.clientWidth : -1;
        }),
      ),
    ).toEqual([0, 0]);

  test('alt får plass i bredden, og resten av verktøyene ligger i «Mer»', async ({ page }) => {
    await page.keyboard.type('Et langt avsnitt som skal brytes flere ganger på en smal skjerm.');
    await limInnBilde(page, 1600, 900);
    await expect(page.locator('.tegning')).toHaveCount(1);
    await ingenSidelengsRulling(page);

    const markeringer = page.getByRole('toolbar', { name: 'Markeringer' });
    await markeringer.getByRole('button', { name: 'Mer', exact: true }).tap();
    await page.getByRole('menuitemcheckbox', { name: 'Rektangel' }).tap();
    const flate = await page.locator('.tegning').boundingBox();
    if (!flate) throw new Error('Bildet vises ikke');
    await page.mouse.move(flate.x + 60, flate.y + 60);
    await page.mouse.down();
    await page.mouse.move(flate.x + 180, flate.y + 130, { steps: 4 });
    await page.mouse.up();
    const slett = markeringer.getByRole('button', { name: 'Slett' });
    await expect(slett).toBeVisible();
    await slett.tap();
    await expect(slett).toBeHidden();

    await page.keyboard.type('Tekst');
    await page.keyboard.press('Shift+Home');
    await knapp(page, 'Mer').tap();
    await page.getByRole('menuitemcheckbox', { name: 'Gjennomstreking' }).tap();
    await expect(dokument(page).locator('s')).toHaveText('Tekst');

    await knapp(page, /^Visning/).tap();
    await page.getByRole('menuitemcheckbox', { name: 'Ark med sideskift' }).tap();
    await expect(page.locator('.ark')).toHaveCount(1);
    await ingenSidelengsRulling(page);
  });

  test('markøren og verktøyene er synlige når skjermtastaturet kommer opp', async ({ page }) => {
    for (let i = 0; i < 20; i++) await page.keyboard.press('Enter');
    await page.keyboard.type('Nederst');
    await page.setViewportSize({ width: 390, height: 400 });
    const bunn = async (sted: ReturnType<Page['locator']>) => {
      const flate = await sted.boundingBox();
      return flate ? flate.y + flate.height : Number.NaN;
    };
    const rad = page.getByRole('toolbar', { name: 'Tekst' });
    await expect.poll(() => bunn(rad)).toBeLessThanOrEqual(400);
    await expect
      .poll(
        async () =>
          (await bunn(dokument(page).getByText('Nederst'))) <= ((await rad.boundingBox())?.y ?? 0),
      )
      .toBe(true);
  });
});
