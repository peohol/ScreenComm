import { expect, test } from '@playwright/test';
import type { Dokument, Tekstblokk } from '../dokument/skjema';
import type { Redaktor } from '../redigering/redaktor';
import { visTestdokument } from '../test/nettleser';
import { testdokument } from '../test/testdokument';

const avsnitt = (tekst: string, over: Partial<Tekstblokk> = {}): Tekstblokk => ({
  type: 'tekst',
  stil: 'brodtekst',
  liste: null,
  innhold: [{ tekst }],
  ...over,
});

const dokument: Dokument = {
  ...testdokument,
  blokker: [
    avsnitt('Ferdig ✅ og bra 😀 her', { stil: 'overskrift1' }),
    avsnitt('Hake ✓, hjerte ❤️, 👩‍💻 og 🇳🇴, 12\u202f000 a\u030a α ⌘ 漢字 a\u200bb\u00adc slutt'),
    avsnitt('if (a) {\n\treturn b;\t// merknad\n\t\tx\tyy\tzzz\n}', { stil: 'kode' }),
    avsnitt('Kolonne\tTo\tTre\nEn lengre kolonne\tTo\tTre'),
    avsnitt('Rekker 😀😀😀😀😀😀😀😀😀😀 ✅✅✅ og 漢字漢字漢字漢字漢字 '.repeat(6)),
    avsnitt('', {
      innhold: [
        { tekst: 'Fet ✓ 😀 x', fet: true },
        { tekst: ' og ✓ y', kursiv: true },
      ],
    }),
  ],
};

test('tabulator, emoji og tegn som mangler, står likt på skjermen og i ombrytingen', async ({
  page,
}) => {
  await visTestdokument(page, dokument);
  const avvik = await page.evaluate(() => {
    const { redaktor } = window as unknown as { redaktor: Redaktor };
    const flate = document.querySelector('.dokument') as HTMLElement;
    const venstre = flate.getBoundingClientRect().left;
    const PUNKT = 72 / 96;
    // Knipning mot neste tegn er ikke med når hvert tegn måles for seg. Den er under ett punkt.
    const paaSkjermen: { tegn: string; x: number; linje: number }[] = [];
    let topp = Number.NaN;
    let linje = -1;
    const gaa = document.createTreeWalker(flate, NodeFilter.SHOW_TEXT);
    for (let node = gaa.nextNode(); node; node = gaa.nextNode()) {
      const tekst = node.textContent ?? '';
      for (const { segment, index } of new Intl.Segmenter('nb').segment(tekst)) {
        if (/^[\s\u200b\u00ad]/.test(segment)) continue;
        const omraade = document.createRange();
        omraade.setStart(node, index);
        omraade.setEnd(node, index + segment.length);
        const r = omraade.getBoundingClientRect();
        const midt = (r.top + r.bottom) / 2;
        if (!(Math.abs(midt - topp) < 8)) linje++;
        topp = midt;
        paaSkjermen.push({ tegn: segment.normalize(), x: (r.left - venstre) * PUNKT, linje });
      }
    }
    const { ark } = redaktor.avledet.ombryting;
    const { maaler } = (redaktor as unknown as { valg: { maaler: Maaler } }).valg;
    const regnet: typeof paaSkjermen = [];
    let y = Number.NaN;
    let nr = -1;
    for (const e of ark.flatMap((a) => a.elementer)) {
      if (e.type !== 'tekst') continue;
      if (e.y !== y) nr++;
      y = e.y;
      for (const { segment, index } of new Intl.Segmenter('nb').segment(e.tekst)) {
        if (/^[\s\u200b\u00ad]/.test(segment)) continue;
        const x = e.x - (20 * 72) / 25.4 + maaler.bredde(e.tekst.slice(0, index), e.skrift);
        regnet.push({ tegn: segment.normalize(), x, linje: nr });
      }
    }
    return {
      antall: [paaSkjermen.length, regnet.length],
      avvik: paaSkjermen.flatMap((s, i) => {
        const r = regnet[i];
        const likt = r?.tegn === s.tegn && r.linje === s.linje && Math.abs(r.x - s.x) < 1;
        return likt ? [] : [{ skjerm: s, regnet: r }];
      }),
    };
  });
  expect(avvik.avvik).toEqual([]);
  expect(avvik.antall[0]).toBe(avvik.antall[1]);
});

type Maaler = { bredde(tekst: string, skrift: object): number };
