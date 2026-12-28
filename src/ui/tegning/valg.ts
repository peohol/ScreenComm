import type { Egenskap, Utseende } from '../../illustrasjon/objekter/regler';

export interface Valgmulighet<V> {
  verdi: V;
  navn: string;
}

/** Trinnene brukeren velger mellom, i punkt på arket. */
const TYKKELSER = {
  strek: [1, 2.25, 4, 7],
  markeringspenn: [6, 12, 20, 32],
  tekstboks: [0.75, 1.5, 2.5, 4],
};
const TYKKELSESNAVN = ['Tynn', 'Middels', 'Tykk', 'Ekstra tykk'];

export function tykkelser(verktoy: string): Valgmulighet<number>[] {
  const trinn =
    verktoy === 'markeringspenn'
      ? TYKKELSER.markeringspenn
      : verktoy.startsWith('tekstboks')
        ? TYKKELSER.tekstboks
        : TYKKELSER.strek;
  return trinn.map((verdi, i) => ({ verdi, navn: TYKKELSESNAVN[i] ?? '' }));
}

export const SKRIFTSTORRELSER: readonly Valgmulighet<number>[] = [
  { verdi: 9, navn: 'Liten' },
  { verdi: 11, navn: 'Middels' },
  { verdi: 14, navn: 'Stor' },
  { verdi: 20, navn: 'Ekstra stor' },
];

export const DEKKEVNER: readonly Valgmulighet<number>[] = [
  { verdi: 1, navn: 'Dekker helt' },
  { verdi: 0.75, navn: '75 %' },
  { verdi: 0.45, navn: '45 %' },
  { verdi: 0.2, navn: '20 %' },
];

export const HJORNER: readonly Valgmulighet<number>[] = [
  { verdi: 0, navn: 'Skarpe' },
  { verdi: 4, navn: 'Litt runde' },
  { verdi: 12, navn: 'Runde' },
];

export const SPISSER: readonly (Valgmulighet<Utseende['spisser']> & { ikon: string })[] = [
  { verdi: 'ingen', navn: 'Ingen spiss', ikon: 'pilspiss-ingen' },
  { verdi: 'slutt', navn: 'Spiss i enden', ikon: 'pilspiss-en' },
  { verdi: 'begge', navn: 'Spiss i begge ender', ikon: 'pilspiss-begge' },
];

/** Bredden på bildet som andel av tekstbredden. null er naturlig størrelse. */
export const BILDESTORRELSER: readonly Valgmulighet<number | null>[] = [
  { verdi: null, navn: 'Automatisk' },
  ...[0.25, 0.5, 0.75, 1].map((verdi) => ({ verdi, navn: `${100 * verdi} % av bredden` })),
];

/** Egenskapene som samles bak én knapp, fordi de sjelden endres. */
export const STREKVALG: readonly Egenskap[] = [
  'tykkelse',
  'spisser',
  'hjorneradius',
  'dekkevne',
  'forbindelse',
];
