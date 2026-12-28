import { expect, it } from 'vitest';
import { nummerer } from '../dokument/nummerering';
import type { Blokk, Tekstbit, Tekstblokk } from '../dokument/skjema';
import { synligInnhold } from '../geometri/innhold';
import { testdokument } from '../test/testdokument';
import { lagMarkdown } from './markdown';
import { lagPrompt } from './prompt';

const grunnlag = (blokker: Blokk[], tittel = '') => {
  const dokument = synligInnhold({ ...testdokument, tittel, blokker });
  return { dokument, numre: nummerer(dokument.blokker) };
};
const tekst = (innhold: string | Tekstbit[], over: Partial<Tekstblokk> = {}): Tekstblokk => ({
  type: 'tekst',
  stil: 'brodtekst',
  liste: null,
  innhold: typeof innhold === 'string' ? [{ tekst: innhold }] : innhold,
  ...over,
});
const punkt = (innhold: string, type: 'punkt' | 'nummer', niva = 0) =>
  tekst(innhold, { liste: { type, niva } });

const testgrunnlag = grunnlag(testdokument.blokker, testdokument.tittel);

it('skriver prompten i leserekkefølge, med brukerens ord og det som må legges ved', () => {
  expect(lagPrompt(testgrunnlag)).toBe(`# Tilbakemelding på påmeldingen

Teksten viser til Bilde 1–2. Bildene følger ikke med teksten og må legges ved.

## Blåbær, øvelse og mål

Knappen «Meld på» er **for liten** på mobil – og den *flytter seg* når feltet \`e-post\` får fokus. ==Det må rettes først.==

[Bilde 1]
Tekst på bildet: Gjør denne større, og bruk ærlig tekst
Kommentar 1: Flytt feltet hit.
Kommentar 2: Fjern denne lenken.

1. Første steg
2. Andre steg

### Bredt skjermbilde

[Bilde 2]
Kommentar 3: Rutenettpunktet fra sak #1.
`);
});

it('skriver Markdown med relative stier, og hver tekst bare én gang', () => {
  expect(lagMarkdown(testgrunnlag)).toBe(`# Tilbakemelding på påmeldingen

## Blåbær, øvelse og mål

Knappen «Meld på» er **for liten** på mobil – og den *flytter seg* når feltet \`e-post\` får fokus. <mark>Det må rettes først.</mark>

![Skjermbilde med teksten «Gjør denne større, og bruk ærlig tekst»](bilder/bilde-1.png)

**Bilde 1**

**Kommentar 1:** Flytt feltet hit.

**Kommentar 2:** Fjern denne lenken.

1. Første steg
2. Andre steg

### Bredt skjermbilde

![Skjermbilde](bilder/bilde-2.png)

**Bilde 2**

**Kommentar 3:** Rutenettpunktet fra sak #1.
`);
});

it('gjentar ikke tittelen når den første overskriften er den samme', () => {
  const blokker = [tekst('Kassen', { stil: 'overskrift1' }), tekst('Rett dette.')];
  expect(lagMarkdown(grunnlag(blokker, ' Kassen '))).toBe('# Kassen\n\nRett dette.\n');
  expect(lagPrompt(grunnlag(blokker))).toBe('# Kassen\n\nRett dette.\n');
});

it('viser tegn som betyr noe i Markdown, slik de ble skrevet', () => {
  const skrevet = '1. *Nå* <b> &amp; [x] snake_case _a_ C:\\mappe\n# ikke overskrift\n---';
  expect(lagMarkdown(grunnlag([tekst(skrevet)]))).toBe(
    [
      '1\\. \\*Nå\\* \\<b> \\&amp; \\[x\\] snake_case \\_a\\_ C:\\\\mappe  ',
      '\\# ikke overskrift  ',
      '\\---\n',
    ].join('\n'),
  );
  expect(lagPrompt(grunnlag([tekst(skrevet)]))).toBe(`${skrevet}\n`);
});

it('holder formateringen gyldig ved mellomrom, midt i ord og når den overlapper', () => {
  const innhold: Tekstbit[] = [
    { tekst: 'Se ' },
    { tekst: 'fet ', fet: true },
    { tekst: 'begge', fet: true, kursiv: true },
    { tekst: ' og', kursiv: true },
    { tekst: ' ' },
    { tekst: 'halv', fet: true },
    { tekst: 'veis `' },
    { tekst: 'a`', kode: true },
    { tekst: 'b', kode: true, farge: '#CC4400' },
  ];
  expect(lagMarkdown(grunnlag([tekst(innhold)]))).toBe(
    'Se **fet *begge*** *og* <strong>halv</strong>veis \\```a`b``\n',
  );
});

it('beholder mellomrom i innskutt kode, fordi strengen kan være nøyaktig', () => {
  const blokker = [
    tekst([
      { tekst: 'Bytt ' },
      { tekst: ' x ', kode: true },
      { tekst: ' med ' },
      { tekst: ' y', kode: true, fet: true },
      { tekst: ' eller ' },
      { tekst: '  ', kode: true },
    ]),
  ];
  // Markdown stryker ett mellomrom på hver side når begge finnes, og det er noe mellom dem.
  expect(lagMarkdown(grunnlag(blokker))).toBe('Bytt `  x  ` med **` y`** eller `  `\n');
  expect(lagPrompt(grunnlag(blokker))).toBe('Bytt ` x ` med **` y`** eller `  `\n');
});

it('beholder nummereringen i lister med nivåer, bilder mellom punktene og ny start', () => {
  const bilde = testdokument.blokker.find((b) => b.type === 'illustrasjon');
  if (!bilde) throw new Error('Mangler bilde');
  const blokker = [
    punkt('En', 'nummer'),
    punkt('Under\nmed ny linje', 'punkt', 1),
    { ...bilde, objekter: [], kommentarer: [] },
    punkt('To', 'nummer'),
    tekst(''),
    punkt('Ny liste', 'nummer'),
  ];
  expect(
    lagPrompt(grunnlag(blokker)),
  ).toBe(`Teksten viser til Bilde 1. Bildet følger ikke med teksten og må legges ved.

1. En
   - Under
     med ny linje

[Bilde 1]

2. To

1) Ny liste
`);
});

it('samler kode i én blokk, med et gjerde koden ikke kan lukke', () => {
  const kode = (t: string) => tekst(t, { stil: 'kode' });
  expect(lagMarkdown(grunnlag([kode('a *b*'), kode('```'), tekst('Slutt')]))).toBe(
    '````\na *b*\n```\n````\n\nSlutt\n',
  );
});

it('sier fra om en kommentar uten tekst, fordi nummeret står på bildet', () => {
  const blokker = testdokument.blokker.map(
    (b): Blokk =>
      b.type === 'illustrasjon'
        ? { ...b, kommentarer: b.kommentarer.map((k) => ({ ...k, tekst: ' ' })) }
        : b,
  );
  expect(lagPrompt(grunnlag(blokker))).toContain('\nKommentar 2: (uten tekst)\n');
});
