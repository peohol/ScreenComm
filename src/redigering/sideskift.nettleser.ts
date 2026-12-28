import { expect, test } from '@playwright/test';
import { nyIllustrasjon } from '../dokument/lag';
import type { Blokk, Dokument } from '../dokument/skjema';
import { visTestdokument } from '../test/nettleser';
import { testdokument } from '../test/testdokument';
import type { Redaktor } from './redaktor';

const SETNINGER = [
  'Knappen «Meld på» er for liten på mobil – og den flytter seg når feltet får fokus.',
  'Se på e-post-feltet: hvorfor står det 12.30-14.00, og ikke kl. 12.30–14.00?',
  'Åpningstidene (hverdager/helg) bør stå øverst; de er vanskelige å finne AVATAR, To, Vi, Ty.',
  'Prøv https://example.com/en/veldig/lang/adresse?med=parametre&og=mer… før neste runde!',
];

/** Seks–sju ark med alle stiler, lister og bilder, så små avvik får hope seg opp. */
const langt: Dokument = {
  ...testdokument,
  blokker: Array.from({ length: 5 }, (_, n) => n).flatMap((n): Blokk[] => [
    { type: 'tekst', stil: 'overskrift2', liste: null, innhold: [{ tekst: `Del ${n + 1}` }] },
    ...SETNINGER.map(
      (_, i): Blokk => ({
        type: 'tekst',
        stil: i === 3 ? 'kode' : 'brodtekst',
        liste: i === 1 ? { type: 'nummer', niva: 0 } : i === 2 ? { type: 'punkt', niva: 1 } : null,
        innhold: Array.from({ length: 8 }, (_, k) => ({
          tekst: `${SETNINGER[(i + k + n) % 4]} `,
          ...(k % 3 === 1 ? { fet: true as const } : k % 5 === 2 ? { kursiv: true as const } : {}),
          ...(k === 4 ? { kode: true as const } : {}),
        })),
      }),
    ),
    ...testdokument.blokker
      .filter((b) => b.type === 'illustrasjon')
      .slice(n % 2, (n % 2) + 1)
      .map((b) => ({
        ...b,
        id: `${b.id}-${n}`,
        objekter: [],
        kommentarer: b.kommentarer.map((k) => ({ ...k, id: `${k.id}-${n}` })),
      })),
  ]),
};

/** Et mobilbilde som fyller arket, så hele kommentarlisten må begynne på det neste. */
const mobilbilde: Dokument = {
  ...testdokument,
  retning: 'staende',
  blokker: [
    {
      ...nyIllustrasjon('b', { bredde: 1170, hoyde: 2532 }),
      kommentarer: Array.from({ length: 60 }, (_, i) => ({
        id: `m${i}`,
        punkt: { x: 100, y: 40 * i + 20 },
        tekst: SETNINGER[i % 4] as string,
        farge: '#a3195b',
      })),
    },
  ],
};

/** Én kommentar som er lengre enn to hele ark, med både linjeskift og linjer som brytes. */
const langKommentar: Dokument = {
  ...mobilbilde,
  blokker: [
    { type: 'tekst', stil: 'brodtekst', liste: null, innhold: [{ tekst: 'Se på dette:' }] },
    {
      ...nyIllustrasjon('b', { bredde: 1600, hoyde: 900 }),
      kommentarer: [6, 170, 6].map((antall, i) => ({
        id: `m${i}`,
        punkt: { x: 100, y: 100 * i + 20 },
        tekst: Array.from(
          { length: antall },
          (_, n) => `${SETNINGER[(n + i) % 4]}${n % 5 === 4 ? '\n' : ' '}`,
        )
          .join('')
          .trim(),
        farge: '#a3195b',
      })),
    },
  ],
};

for (const [navn, dokument] of [
  ['testdokumentet', testdokument],
  ['et langt dokument', langt],
  ['et mobilbilde med mange kommentarer', mobilbilde],
  ['en kommentar over flere ark', langKommentar],
] as const) {
  test(`sideskiftene i ${navn} faller likt på skjermen og i ombrytingen`, async ({ page }) => {
    await visTestdokument(page, dokument);
    const { ark, avvik, rettet } = await page.evaluate(async () => {
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const { redaktor } = window as unknown as { redaktor: Redaktor };
      const { ombryting } = redaktor.avledet;
      const arkflater = [...document.querySelectorAll('.ark')].map((e) =>
        e.getBoundingClientRect(),
      );
      const skillene = [...document.querySelectorAll<HTMLElement>('.arkskille')];
      const skiller = skillene.map((e) => e.getBoundingClientRect());
      const toppmarg = (18 * 96) / 25.4;
      return {
        ark: ombryting.ark.length,
        // Bunnen av hvert skille skal være der toppmargen på neste ark slutter.
        avvik: skiller.map((s, i) => s.bottom - ((arkflater[i + 1]?.top ?? 0) + toppmarg)),
        // I Chromium skal ombrytingen stemme av seg selv, uten at skillene rettes etterpå.
        rettet: skillene.some((e) => e.style.getPropertyValue('--retting')),
      };
    });
    expect(rettet).toBe(false);
    expect(ark).toBeGreaterThan(1);
    expect(avvik).toHaveLength(ark - 1);
    expect(avvik.filter((a) => Math.abs(a) >= 1)).toEqual([]);
  });
}

test('neste ark begynner riktig også når nettleseren bryter en linje et annet sted', async ({
  page,
}) => {
  await visTestdokument(page, langt);
  // En ekstra linje på det første og det tredje arket, slik Firefox kan gi etter en skråstrek.
  const topper = () =>
    page.evaluate(() => {
      const flater = [...document.querySelectorAll('.ark')].map((e) => e.getBoundingClientRect());
      return [...document.querySelectorAll('.arkskille')].map(
        (e, i) => e.getBoundingClientRect().bottom - (flater[i + 1]?.top ?? 0),
      );
    });
  const riktig = await topper();
  expect(riktig.length).toBeGreaterThan(3);
  await page.addStyleTag({
    content: `.dokument > :nth-child(2) { padding-bottom: 22px }
      .dokument > :nth-child(2 of .arkskille) + * { padding-bottom: 22px }`,
  });
  await expect(page.locator('.arkskille[style*="--retting:"]').first()).toBeAttached();
  await expect
    .poll(async () => (await topper()).every((t, i) => Math.abs(t - (riktig[i] ?? 0)) < 1))
    .toBe(true);
});

test('en lang kommentar deles ved det samme tegnet på skjermen og i ombrytingen', async ({
  page,
}) => {
  await visTestdokument(page, langKommentar);
  const deler = await page.evaluate(() => {
    const { redaktor } = window as unknown as { redaktor: Redaktor };
    const skiller = [...document.querySelectorAll('.arkskille')].map((e) =>
      e.getBoundingClientRect(),
    );
    return redaktor.avledet.ombryting.ark.slice(1).map(({ start }, i) => {
      const felt = document.querySelector(`[data-kommentar="${start.kommentarId}"] .kommentarfelt`);
      // Hvert tegn i teksten, og linjeskiftene, med plassen de har på skjermen.
      const plasser: DOMRect[] = [];
      for (const node of felt?.childNodes ?? []) {
        for (let n = 0; n < (node.nodeName === 'BR' ? 1 : (node.textContent ?? '').length); n++) {
          const omraade = document.createRange();
          if (node.nodeName === 'BR') omraade.selectNode(node);
          else {
            omraade.setStart(node, n);
            omraade.setEnd(node, n + 1);
          }
          plasser.push(omraade.getBoundingClientRect());
        }
      }
      const skille = skiller[i] as DOMRect;
      return {
        midtI: start.tegn > 0,
        // Mellomrommet på slutten av linjen kan henge utenfor, så se på tegnet foran det.
        forOver: (plasser[start.tegn - 2]?.bottom ?? Infinity) <= skille.top + 1,
        resten: (plasser[start.tegn]?.top ?? 0) >= skille.bottom - 1,
      };
    });
  });
  expect(deler.length).toBeGreaterThanOrEqual(3);
  expect(deler).toEqual(deler.map(() => ({ midtI: true, forOver: true, resten: true })));
});
