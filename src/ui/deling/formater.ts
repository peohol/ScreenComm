import type { Delingsgrunnlag } from '../../deling/klargjoring';
import { lagMarkdownpakke } from '../../deling/markdown';
import { type Delingsfil, lagBildefil, lagBildepakke } from '../../deling/png';
import { filnavn, visningstittel } from '../../dokument/tittel';
import type { Tekstmaaler } from '../../gjengivelse/tekstmaal';
import { etterlast } from '../etterlast';
import { lastNed } from '../lastNed';
import { kopierBilde, kopierTekst } from './utklipp';

/** PDF-koden er stor, og hentes i bakgrunnen etter oppstart. */
export const pdf = etterlast(() => import('../../deling/pdf'));

export interface Handling {
  navn: string;
  ikon: string;
  /** Vises på knappen mens det arbeides. */
  underveis: string;
  /**
   * Gjør alt klart, og gir tilbake det siste steget, som returnerer kvitteringen. Det siste steget
   * utføres ikke hvis brukeren har ombestemt seg i mellomtiden.
   */
  utfor: () => Promise<() => string>;
}

/** Det som vises akkurat nå, og derfor det som blir delt. */
export interface Delingsvalg {
  grunnlag: Delingsgrunnlag;
  maaler: Tekstmaaler;
  prompt: string;
  bildeId: string | null;
}

export interface Format {
  id: 'pdf' | 'prompt' | 'markdown' | 'png';
  navn: string;
  forklaring: string;
  ikon: string;
  /** Hovedhandlingen først. */
  handlinger: (valg: Delingsvalg) => Handling[];
}

const nedlasting = (navn: string, ikon: string, lag: () => Promise<Delingsfil>): Handling => ({
  navn,
  ikon,
  underveis: 'Lager filen …',
  utfor: async () => {
    const fil = await lag();
    return () => {
      lastNed(fil.innhold, fil.navn);
      return `Nettleseren laster ned «${fil.navn}».`;
    };
  },
});

const kopiering = (
  navn: string,
  ikon: string,
  kvittering: string,
  kopier: () => Promise<void>,
): Handling => ({
  navn,
  ikon,
  underveis: 'Kopierer …',
  utfor: async () => {
    await kopier();
    return () => kvittering;
  },
});

async function lagPdffil({ grunnlag, maaler }: Delingsvalg): Promise<Delingsfil> {
  const { lagPdf } = await pdf.bruk();
  const data = new Uint8Array(await lagPdf(grunnlag, maaler));
  return {
    navn: filnavn(visningstittel(grunnlag.dokument), 'pdf'),
    innhold: new Blob([data], { type: 'application/pdf' }),
  };
}

export const formater: readonly Format[] = [
  {
    id: 'pdf',
    navn: 'PDF',
    forklaring: 'Hele dokumentet på A4-ark',
    ikon: 'pdf',
    handlinger: (valg) => [nedlasting('Last ned PDF', 'pdf', () => lagPdffil(valg))],
  },
  {
    id: 'prompt',
    navn: 'Prompt',
    forklaring: 'Tekst til en KI-agent',
    ikon: 'kopier-prompt',
    handlinger: ({ grunnlag, maaler, prompt }) => {
      const antall = grunnlag.numre.bilder.size;
      const bildene = antall === 1 ? 'bildet' : 'bildene';
      const husk = antall > 0 ? ` Husk å legge ved ${bildene}.` : '';
      return [
        kopiering('Kopier prompt', 'kopier-prompt', `Prompten er kopiert.${husk}`, () =>
          kopierTekst(prompt),
        ),
        ...(antall > 0
          ? [nedlasting(`Last ned ${bildene}`, 'last-ned', () => lagBildepakke(grunnlag, maaler))]
          : []),
      ];
    },
  },
  {
    id: 'markdown',
    navn: 'Markdown',
    forklaring: 'Tekst og bilder i en ZIP-fil',
    ikon: 'markdown',
    handlinger: ({ grunnlag, maaler }) => [
      nedlasting('Last ned Markdown', 'markdown', () => lagMarkdownpakke(grunnlag, maaler)),
    ],
  },
  {
    id: 'png',
    navn: 'PNG',
    forklaring: 'Ett bilde med kommentarene',
    ikon: 'png',
    handlinger: ({ grunnlag, maaler, bildeId }) => {
      if (!bildeId) return [];
      const lag = () => lagBildefil(grunnlag, bildeId, maaler);
      return [
        nedlasting('Last ned PNG', 'png', lag),
        kopiering('Kopier bildet', 'kopier', 'Bildet er kopiert.', () =>
          kopierBilde(lag().then((fil) => fil.innhold)),
        ),
      ];
    },
  },
];

const NOKKEL = 'screencomm.delingsformat';

/** Det brukeren delte i sist, så det er ett klikk og Enter neste gang også. */
export function sisteFormat(): Format {
  let id: string | null = null;
  try {
    id = localStorage.getItem(NOKKEL);
  } catch {
    // Uten lager gjelder hovedformatet.
  }
  return formater.find((f) => f.id === id) ?? (formater[0] as Format);
}

export function huskFormat({ id }: Format): void {
  try {
    localStorage.setItem(NOKKEL, id);
  } catch {
    // Valget gjelder bare denne gangen.
  }
}
