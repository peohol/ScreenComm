import { createRoot } from 'react-dom/client';
import '../design/fonter/fonter.css';
import '../design/tokens.css';
import '../ui/app.css';
import { klargjorForDeling } from '../deling/klargjoring';
import { lagPdf } from '../deling/pdf';
import type { Dokument } from '../dokument/skjema';
import { lastFonter } from '../gjengivelse/lastfonter';
import { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { tegnetilstand } from '../illustrasjon/tilstand';
import { Festelager } from '../illustrasjon/visning';
import { snarveier } from '../kommandoer/register';
import { Redaktor } from '../redigering/redaktor';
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

export async function pdfAv(dokument: Dokument): Promise<Uint8Array> {
  const fonter = await lastFonter();
  const bilde = await testbilde();
  return lagPdf(
    await klargjorForDeling(dokument, async () => bilde, new Tekstmaaler(fonter)),
    fonter,
  );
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
