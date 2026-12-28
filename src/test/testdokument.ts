import type { Dokument, Illustrasjon, Rekt, Tekstblokk } from '../dokument/skjema';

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
