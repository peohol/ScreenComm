import { expect, type Page } from '@playwright/test';
import { nyIllustrasjon } from '../dokument/lag';
import type { Blokk, Dokument, Illustrasjon, Objekt, Punkt } from '../dokument/skjema';
import type { Redaktor } from '../redigering/redaktor';
import { visTestdokument } from './nettleser';
import { TESTBILDE, testdokument } from './testdokument';

export const avsnitt = (tekst: string): Blokk => ({
  type: 'tekst',
  stil: 'brodtekst',
  liste: null,
  innhold: [{ tekst }],
});

export const dokument = (over: Partial<Illustrasjon> = {}): Dokument => ({
  ...testdokument,
  blokker: [
    avsnitt('Over bildet'),
    { ...nyIllustrasjon(TESTBILDE.id, TESTBILDE.storrelse), id: 'bilde', ...over },
    avsnitt('Under bildet'),
  ],
});

/** Åpner dokumentet med bildet valgt og et verktøy klart. */
export async function apne(page: Page, verktoy: string | null, over: Partial<Illustrasjon> = {}) {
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

export const bildet = (page: Page) =>
  page.evaluate(() => {
    const { redaktor } = window as unknown as { redaktor: Redaktor };
    const ill = redaktor.avledet.innhold.blokker.find((b) => b.type === 'illustrasjon');
    return ill as Illustrasjon;
  });
export const objekter = async (page: Page): Promise<Objekt[]> => (await bildet(page)).objekter;
export const siste = async (page: Page) => (await objekter(page)).at(-1) as Objekt;

/** Fra kildepiksler til skjermen. Nettleseren regner, så appens egen omregning prøves mot en fasit. */
export const paaSkjermen = (page: Page, punkter: Punkt[]) =>
  page.evaluate((punkter) => {
    const matrise = document.querySelector<SVGSVGElement>('.tegning')?.getScreenCTM();
    return punkter.map(({ x, y }) => {
      const p = new DOMPoint(x, y).matrixTransform(matrise ?? undefined);
      return { x: p.x, y: p.y };
    });
  }, punkter);

export async function dra(page: Page, kilde: [number, number][], slipp = true) {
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

/** Så mange desimaler skal stemme. -1 er på nærmeste tier. */
export const naer = (x: number, y: number, desimaler: number) => ({
  x: expect.closeTo(x, desimaler),
  y: expect.closeTo(y, desimaler),
});

/** Zoomer hele arket, slik visningen i appen gjør. Må vinne over målene appen selv setter. */
export const settZoom = (page: Page, zoom: number) =>
  page.addStyleTag({
    content: `.bunke{transform:scale(${zoom})!important;--visningszoom:${zoom}!important}`,
  });

/** Slår beskjæringen av eller på for det valgte bildet. */
export const startBeskjaering = (page: Page) =>
  page.evaluate(async () => {
    const { vekslBeskjaering } = await import(
      /* @vite-ignore */ '/src/illustrasjon/beskjaering/handlinger.ts' as string
    );
    (window as unknown as { redaktor: Redaktor }).redaktor.utfor(vekslBeskjaering);
  });
