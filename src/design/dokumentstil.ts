/**
 * Utseendet til selve dokumentet: det som lagres, sideinndeles og eksporteres.
 * Skjerm, sideinndeling og PDF skal lese de samme verdiene herfra.
 * Alle mål er i punkt (1 pt = 1/72 tomme) når ikke annet står.
 */

export type Skriftfamilie = 'Literata' | 'Schibsted Grotesk' | 'JetBrains Mono';

export interface Tekststil {
  familie: Skriftfamilie;
  vekt: 400 | 500 | 700;
  storrelse: number;
  /** Linjehøyde som andel av skriftstørrelsen. */
  linjehoyde: number;
  /** Sperring som andel av skriftstørrelsen. */
  sperring: number;
  luftFor: number;
  luftEtter: number;
}

const overskrift = { familie: 'Schibsted Grotesk', vekt: 700 } as const;

export const tekststiler = {
  brodtekst: {
    familie: 'Literata',
    vekt: 400,
    storrelse: 11,
    linjehoyde: 1.5,
    sperring: 0,
    luftFor: 0,
    luftEtter: 7,
  },
  overskrift1: {
    ...overskrift,
    storrelse: 22,
    linjehoyde: 1.15,
    sperring: -0.018,
    luftFor: 20,
    luftEtter: 8,
  },
  overskrift2: {
    ...overskrift,
    storrelse: 15.5,
    linjehoyde: 1.25,
    sperring: -0.012,
    luftFor: 16,
    luftEtter: 5,
  },
  overskrift3: {
    ...overskrift,
    storrelse: 12,
    linjehoyde: 1.35,
    sperring: -0.005,
    luftFor: 12,
    luftEtter: 3,
  },
  kode: {
    familie: 'JetBrains Mono',
    vekt: 400,
    storrelse: 9.5,
    linjehoyde: 1.5,
    sperring: 0,
    luftFor: 0,
    luftEtter: 7,
  },
  kommentar: {
    familie: 'Literata',
    vekt: 400,
    storrelse: 10,
    // Hele skjermpiksler (20), som i brødtekst og kode. Ellers forskyves lange lister på skjermen.
    linjehoyde: 1.5,
    sperring: 0,
    luftFor: 0,
    luftEtter: 4,
  },
  bildetekst: {
    familie: 'Schibsted Grotesk',
    vekt: 500,
    storrelse: 8,
    linjehoyde: 1.5,
    sperring: 0,
    luftFor: 4,
    luftEtter: 4,
  },
  tekstboks: {
    familie: 'Schibsted Grotesk',
    vekt: 500,
    storrelse: 10,
    linjehoyde: 1.35,
    sperring: 0,
    luftFor: 0,
    luftEtter: 0,
  },
  markor: {
    familie: 'Schibsted Grotesk',
    vekt: 700,
    storrelse: 9.5,
    linjehoyde: 1,
    sperring: 0,
    luftFor: 0,
    luftEtter: 0,
  },
} satisfies Record<string, Tekststil>;

/** Lister og kommentarer, i punkt. Luften mellom punktene erstatter tekststilens egen. */
export const liste = { innrykk: 18, luftMellom: 3 } as const;

/** A4 i millimeter, stående. Liggende bytter bredde og høyde. */
export const ark = {
  bredde: 210,
  hoyde: 297,
  marg: { topp: 18, side: 20, bunn: 20 },
  /** Luft over og under en illustrasjon, i punkt. */
  luftRundtIllustrasjon: 10,
} as const;

export interface Farge {
  id: string;
  navn: string;
  verdi: string;
  /** For lys til å synes alene på hvitt. Verktøyikonet får da omriss, se ikoner.css. */
  lys?: true;
}

export const tekstfarge = '#12332D';

/**
 * Strek-, fyll- og tekstfarger. Den første er standard for markeringer.
 * Farger uten `lys` har minst 4,5:1 mot hvitt, så de kan leses som tekst.
 */
export const farger: readonly Farge[] = [
  { id: 'pek', navn: 'Magenta', verdi: '#D8127D' },
  { id: 'oransje', navn: 'Oransje', verdi: '#CC4400' },
  { id: 'gul', navn: 'Gul', verdi: '#FFD43B', lys: true },
  { id: 'gronn', navn: 'Grønn', verdi: '#188245' },
  { id: 'bla', navn: 'Blå', verdi: '#1F66E5' },
  { id: 'blekk', navn: 'Blekk', verdi: tekstfarge },
  { id: 'hvit', navn: 'Hvit', verdi: '#FFFFFF', lys: true },
];

/** Bakgrunner for uthevet tekst. Den første er standard. */
export const uthevinger: readonly Farge[] = [
  { id: 'gul', navn: 'Gul', verdi: '#FFE57A' },
  { id: 'rosa', navn: 'Rosa', verdi: '#FFC6E1' },
  { id: 'gronn', navn: 'Grønn', verdi: '#BFEBCF' },
  { id: 'bla', navn: 'Blå', verdi: '#C6DEFF' },
];

/** Markeringspennen er gjennomskinnelig og legges oppå skjermbildet. */
export const markeringspenn = { farge: '#FFD43B', dekkevne: 0.45 } as const;
