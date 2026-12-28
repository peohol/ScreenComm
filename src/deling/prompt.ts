import type { Illustrasjon } from '../dokument/skjema';
import type { Delingsgrunnlag } from './klargjoring';
import { type Merke, type Skrivemaate, skrivTekst, UTEN_TEKST } from './tekst';

const TEGN: Record<Merke, string> = {
  fet: '**',
  kursiv: '*',
  gjennomstreket: '~~',
  utheving: '==',
};

/** Ordene står nøyaktig som brukeren skrev dem, uten omskriving av spesialtegn. */
const SOM_SKREVET: Skrivemaate = {
  rens: (tekst) => tekst,
  merk: (tekst, merke) => `${TEGN[merke]}${tekst}${TEGN[merke]}`,
  strykerLuftIKode: false,
  overskrift: (niva, tekst) => `${'#'.repeat(niva)} ${tekst}`,
  linjeskift: '\n',
};

/** Tekst som kan limes rett inn til en kodeagent eller en kollega, sammen med bildene. */
export function lagPrompt({ dokument, numre }: Pick<Delingsgrunnlag, 'dokument' | 'numre'>) {
  return skrivTekst(dokument, SOM_SKREVET, {
    innledning: vedlegg(numre.bilder.size),
    bilde: (illustrasjon) => beskriv(illustrasjon, numre),
  });
}

function vedlegg(antall: number): string {
  if (antall === 0) return '';
  return antall === 1
    ? 'Teksten viser til Bilde 1. Bildet følger ikke med teksten og må legges ved.'
    : `Teksten viser til Bilde 1–${antall}. Bildene følger ikke med teksten og må legges ved.`;
}

function beskriv(
  { id, objekter, kommentarer }: Illustrasjon,
  numre: Delingsgrunnlag['numre'],
): string {
  const rykkInn = (tekst: string) => tekst.trim().replaceAll('\n', '\n  ');
  const bokser = objekter.flatMap((o) => (o.type === 'tekstboks' && o.tekst.trim() ? [o] : []));
  return [
    `[Bilde ${numre.bilder.get(id)}]`,
    ...bokser.map((boks) => `Tekst på bildet: ${rykkInn(boks.tekst)}`),
    ...kommentarer.map(
      (k) => `Kommentar ${numre.kommentarer.get(k.id)}: ${rykkInn(k.tekst) || UTEN_TEKST}`,
    ),
  ].join('\n');
}
