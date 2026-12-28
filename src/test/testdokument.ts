import type { Dokument, Illustrasjon, Objekt, Rekt, Tekstblokk } from '../dokument/skjema';

/**
 * Felles syntetisk dokument som alle deler kan prøves mot. Det har de vanligste objekttypene,
 * en boks utenfor bildet, sladd, beskjæring, norske tegn, lister, og stående og liggende ark.
 */
export const TESTBILDE = { id: 'testbilde', storrelse: { bredde: 1600, hoyde: 900 } } as const;

const HELE: Rekt = { x: 0, y: 0, ...TESTBILDE.storrelse };
const PEK = '#D8127D';

const tekst = (innhold: string, over: Partial<Tekstblokk> = {}): Tekstblokk => ({
  type: 'tekst',
  stil: 'brodtekst',
  liste: null,
  innhold: innhold ? [{ tekst: innhold }] : [],
  ...over,
});

const illustrasjon = (over: Partial<Illustrasjon>): Illustrasjon => ({
  type: 'illustrasjon',
  id: 'ill',
  bildeId: TESTBILDE.id,
  kildestorrelse: TESTBILDE.storrelse,
  beskjaering: HELE,
  visningsbredde: null,
  objekter: [],
  kommentarer: [],
  ...over,
});

export const testdokument: Dokument = {
  format: 1,
  id: 'testdokument',
  revisjon: 0,
  tittel: 'Tilbakemelding på påmeldingen',
  opprettet: '2026-12-28T12:00:00.000Z',
  endret: '2026-12-28T12:00:00.000Z',
  retning: 'staende',
  blokker: [
    tekst('Blåbær, øvelse og mål', { stil: 'overskrift1' }),
    {
      ...tekst(''),
      innhold: [
        { tekst: 'Knappen «Meld på» er ' },
        { tekst: 'for liten', fet: true },
        { tekst: ' på mobil – og den ' },
        { tekst: 'flytter seg', kursiv: true },
        { tekst: ' når feltet ' },
        { tekst: 'e-post', kode: true },
        { tekst: ' får fokus. ' },
        { tekst: 'Det må rettes først.', utheving: '#FFE57A' },
      ],
    },
    illustrasjon({
      id: 'ill-1',
      objekter: [
        {
          type: 'linje',
          id: 'pil',
          plassertI: HELE,
          dekkevne: 1,
          farge: PEK,
          tykkelse: 8,
          spisser: 'slutt',
          fra: { x: 600, y: 700 },
          til: { x: 1000, y: 500 },
        },
        {
          type: 'tekstboks',
          id: 'boks',
          plassertI: HELE,
          dekkevne: 1,
          rekt: { x: 1650, y: 300, bredde: 420, hoyde: 134 },
          tekst: 'Gjør denne større, og bruk ærlig tekst',
          skriftstorrelse: 40,
          tekstfarge: '#12332D',
          bakgrunn: '#FFFFFF',
          ramme: { farge: PEK, tykkelse: 5 },
          hjorneradius: 16,
          pekerstrek: { farge: PEK, tykkelse: 6 },
          pekere: [{ id: 'peker', maal: { x: 1200, y: 200 } }],
        },
        { type: 'sladd', id: 'sladd', rekt: { x: 100, y: 100, bredde: 300, hoyde: 80 } },
      ],
      kommentarer: [
        { id: 'k1', punkt: { x: 300, y: 600 }, tekst: 'Flytt feltet hit.', farge: PEK },
        { id: 'k2', punkt: { x: 1400, y: 800 }, tekst: 'Fjern denne lenken.', farge: PEK },
      ],
    }),
    tekst('Første steg', { liste: { type: 'nummer', niva: 0 } }),
    tekst('Andre steg', { liste: { type: 'nummer', niva: 0 } }),
    { type: 'sideskift', retning: 'liggende' },
    tekst('Bredt skjermbilde', { stil: 'overskrift2' }),
    illustrasjon({
      id: 'ill-2',
      beskjaering: { x: 200, y: 100, bredde: 1200, hoyde: 700 },
      kommentarer: [
        { id: 'k3', punkt: { x: 1000, y: 500 }, tekst: 'Rutenettpunktet fra sak #1.', farge: PEK },
        { id: 'k4', punkt: { x: 50, y: 50 }, tekst: 'Skal ikke deles.', farge: PEK },
      ],
    }),
  ],
};

/** Samme bilde to ganger, med alt som kan røpe noe: under sladden, utenfor utsnittet og i filen. */
export const hemmelig: Dokument = (() => {
  const plassertI = { x: 0, y: 0, ...TESTBILDE.storrelse };
  const felles = { plassertI, dekkevne: 1 };
  const strek = { farge: '#D8127D', tykkelse: 5 };
  const boks = (id: string, x: number, y: number, tekst: string): Objekt => ({
    ...felles,
    type: 'tekstboks',
    id,
    rekt: { x, y, bredde: 200, hoyde: 60 },
    tekst,
    skriftstorrelse: 30,
    tekstfarge: '#12332D',
    bakgrunn: null,
    ramme: null,
    hjorneradius: 0,
    pekerstrek: strek,
    pekere: [],
  });
  const utsnitt: Objekt = {
    ...felles,
    type: 'utsnitt',
    id: 'utsnitt',
    // Halvt over det som sladdes, og halvt over det som er synlig.
    kilde: { x: 500, y: 150, bredde: 400, hoyde: 200 },
    maal: { x: 400, y: 400, bredde: 800, hoyde: 390 },
    ramme: strek,
    forbindelse: true,
  };
  const bilde = {
    ...illustrasjon({}),
    beskjaering: { x: 200, y: 100, bredde: 1200, hoyde: 700 },
  };
  return {
    ...testdokument,
    blokker: [
      { ...bilde, id: 'a', objekter: [utsnitt] },
      {
        ...bilde,
        id: 'b',
        objekter: [
          { type: 'sladd', id: 'sladd', rekt: { x: 300, y: 200, bredde: 400, hoyde: 100 } },
          boks('b1', 350, 210, 'Røpet under'),
          boks('b2', 20, 20, 'Røpet utenfor'),
          boks('b3', 800, 600, 'Synlig boks'),
        ],
        kommentarer: [
          { id: 'k', punkt: { x: 50, y: 850 }, tekst: 'Røpet kommentar', farge: '#D8127D' },
        ],
      },
    ],
  };
})();
