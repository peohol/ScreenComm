import { createRoot } from 'react-dom/client';
import '../design/fonter/fonter.css';
import '../design/tokens.css';
import '../design/ikoner/ikoner.css';
import '../ui/app.css';
import { klargjorForDeling } from '../deling/klargjoring';
import { tegnFlate } from '../deling/lerret';
import { lagMarkdownpakke } from '../deling/markdown';
import { lagPdf } from '../deling/pdf';
import { type Delingsfil, lagBildefil } from '../deling/png';
import { lagPrompt } from '../deling/prompt';
import type { Dokument } from '../dokument/skjema';
import { lastFonter } from '../gjengivelse/lastfonter';
import { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { tegnetilstand } from '../illustrasjon/tilstand';
import { Festelager } from '../illustrasjon/visning';
import { snarveier } from '../kommandoer/register';
import { Redaktor } from '../redigering/redaktor';
import { Eksportvindu } from '../ui/deling/Eksportvindu';
import { Skriveflate } from '../ui/Skriveflate';
import { TESTBILDE } from './testdokument';

/**
 * Prøvebenk som kjøres i en ekte nettleser fra testene (*.nettleser.ts). Testbildet er et rutenett
 * der hver rute på 100 × 100 har egen farge: rød = kolonne × 10, grønn = rad × 20, blå = 200.
 */
export async function testbilde(): Promise<Blob> {
  const { bredde, hoyde } = TESTBILDE.storrelse;
  const flate = new OffscreenCanvas(bredde, hoyde);
  const ctx = flate.getContext('2d');
  if (!ctx) throw new Error('Mangler lerret');
  for (let x = 0; x < bredde / 100; x++) {
    for (let y = 0; y < hoyde / 100; y++) {
      ctx.fillStyle = `rgb(${x * 10} ${y * 20} 200)`;
      ctx.fillRect(x * 100, y * 100, 100, 100);
    }
  }
  return flate.convertToBlob();
}

/** Farger og tekst som aldri skal kunne finnes igjen i noe som deles. */
const HEMMELIG = { utenfor: '#c0ffee', sladdet: '#facade', metadata: 'HEMMELIG METADATA' };

/** Hvitt mellom (200, 100) og (1400, 800), unntatt feltet som skal sladdes. PNG med kommentar. */
async function hemmeligBilde(): Promise<Blob> {
  const { bredde, hoyde } = TESTBILDE.storrelse;
  const flate = new OffscreenCanvas(bredde, hoyde);
  const ctx = flate.getContext('2d');
  if (!ctx) throw new Error('Mangler lerret');
  ctx.fillStyle = HEMMELIG.utenfor;
  ctx.fillRect(0, 0, bredde, hoyde);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(200, 100, 1200, 700);
  ctx.fillStyle = HEMMELIG.sladdet;
  ctx.fillRect(300, 200, 400, 100);
  // Lesere stopper ved slutten av bildet, så det som ligger etter, følger bare med filen.
  return new Blob([await flate.convertToBlob(), HEMMELIG.metadata], { type: 'image/png' });
}

const PROVEBILDER = {
  rutenett: testbilde,
  hemmelig: hemmeligBilde,
  'feil maal': async () => {
    const flate = new OffscreenCanvas(900, 1600);
    flate.getContext('2d');
    return flate.convertToBlob();
  },
  skadet: async () => new Blob(['ikke et bilde'], { type: 'image/png' }),
};
export type Provebilde = keyof typeof PROVEBILDER;

async function grunnlagFor(dokument: Dokument, bilde: Provebilde) {
  const maaler = new Tekstmaaler(await lastFonter());
  const original = await PROVEBILDER[bilde]();
  return { maaler, grunnlag: klargjorForDeling(dokument, async () => original, maaler) };
}

export async function pdfAv(dokument: Dokument, bilde: Provebilde): Promise<Uint8Array> {
  const { grunnlag, maaler } = await grunnlagFor(dokument, bilde);
  return lagPdf(grunnlag, maaler);
}

/** De andre delingsformatene: pakken med Markdown, én PNG per bilde, og prompten. */
export async function filerAv(dokument: Dokument, bilde: Provebilde) {
  const { grunnlag, maaler } = await grunnlagFor(dokument, bilde);
  const les = async ({ navn, innhold }: Delingsfil) => ({
    navn,
    bytes: new Uint8Array(await innhold.arrayBuffer()),
  });
  const png = [];
  for (const id of grunnlag.numre.bilder.keys()) {
    png.push(await les(await lagBildefil(grunnlag, id, maaler)));
  }
  return {
    markdown: await les(await lagMarkdownpakke(grunnlag, maaler)),
    png,
    prompt: lagPrompt(grunnlag),
  };
}

/** Alle fargene i forhåndsvisningen av arkene, som #rrggbb. */
export async function fargerIVisningen(dokument: Dokument, bilde: Provebilde): Promise<string[]> {
  const { grunnlag, maaler } = await grunnlagFor(dokument, bilde);
  const farger = new Set<number>();
  for (const ark of grunnlag.ombryting.ark) {
    const flate = await tegnFlate(ark, 2, grunnlag, maaler);
    const piksler = flate.getContext('2d')?.getImageData(0, 0, flate.width, flate.height);
    for (const p of new Uint32Array(piksler?.data.buffer ?? [])) farger.add(p & 0xffffff);
  }
  const hex = (v: number) => (v & 255).toString(16).padStart(2, '0');
  return [...farger].map((p) => `#${hex(p)}${hex(p >> 8)}${hex(p >> 16)}`);
}

export async function visDokument(dokument: Dokument): Promise<Redaktor> {
  const maaler = new Tekstmaaler(await lastFonter());
  const bilde = await testbilde();
  const adresse = URL.createObjectURL(bilde);
  const bildeadresse = () => adresse;
  const fester = new Festelager();
  const redaktor = new Redaktor(
    {
      maaler,
      bildeadresse,
      hentOriginal: async () => bilde,
      illustrasjonsvisning: fester.lagVisning,
      utvidelser: [tegnetilstand(maaler)],
      snarveier,
      leggTilBilde: async () => TESTBILDE,
    },
    dokument,
  );
  const sted = document.createElement('div');
  document.body.replaceChildren(sted);
  createRoot(sted).render(<Skriveflate {...{ redaktor, fester, bildeadresse }} />);
  await document.fonts.ready;
  return redaktor;
}

/** Åpner eksportvinduet for dokumentet, uten resten av appen. */
export async function visEksport(dokument: Dokument, bilde: Provebilde): Promise<void> {
  const maaler = new Tekstmaaler(await lastFonter());
  const original = await PROVEBILDER[bilde]();
  const sted = document.createElement('div');
  document.body.replaceChildren(sted);
  const rot = createRoot(sted);
  rot.render(
    <Eksportvindu
      dokument={() => dokument}
      hentOriginal={async () => original}
      maaler={maaler}
      lukk={() => rot.render(<p>Lukket</p>)}
    />,
  );
}
