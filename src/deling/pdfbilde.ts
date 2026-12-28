import type { PDFDocument, PDFRef } from '@cantoo/pdf-lib';
import { pust } from './pust';

/** Nettleseren pakker på hovedtråden. Så mange byte tar lite nok tid til at det aldri merkes. */
const BYTE_PER_OMGANG = 400_000;

/** Radfilteret «Up» i PNG, som PDF også bruker. */
const FORSKJELL_FRA_RADEN_OVER = 2;

type Kanaler =
  { navn: 'DeviceRGB'; fra: readonly [0, 1, 2] } | { navn: 'DeviceGray'; fra: readonly [3] };
const FARGER: Kanaler = { navn: 'DeviceRGB', fra: [0, 1, 2] };
const GJENNOMSIKTIGHET: Kanaler = { navn: 'DeviceGray', fra: [3] };

/** Legger pikslene tapsfritt inn i PDF-en, uten metadata fra originalen. */
export async function byggInnBilde(
  pdf: PDFDocument,
  flate: OffscreenCanvas,
  gjennomsiktig = false,
): Promise<PDFRef> {
  const { width, height } = flate;
  const ctx = flate.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Nettleseren kunne ikke lese bildet');
  const les = (kanaler: Kanaler) => pakk(ctx, width, height, kanaler.fra);

  const strom = async (kanaler: Kanaler, ekstra: Record<string, PDFRef> = {}) =>
    pdf.context.register(
      pdf.context.stream(await les(kanaler), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: width,
        Height: height,
        ColorSpace: kanaler.navn,
        BitsPerComponent: 8,
        Filter: 'FlateDecode',
        DecodeParms: {
          Predictor: 15,
          Colors: kanaler.fra.length,
          BitsPerComponent: 8,
          Columns: width,
        },
        ...ekstra,
      }),
    );
  return strom(FARGER, gjennomsiktig ? { SMask: await strom(GJENNOMSIKTIGHET) } : {});
}

/** Komprimerer med nettleserens egen pakker, noen rader om gangen så siden aldri fryser. */
async function pakk(
  ctx: OffscreenCanvasRenderingContext2D,
  bredde: number,
  hoyde: number,
  kanaler: readonly number[],
): Promise<Uint8Array> {
  const pakker = new CompressionStream('deflate');
  const ferdig = new Response(pakker.readable).arrayBuffer();
  const skriver = pakker.writable.getWriter();
  const rad = bredde * kanaler.length + 1;
  const rader = Math.max(1, Math.floor(BYTE_PER_OMGANG / rad));
  for (let topp = 0; topp < hoyde; topp += rader) {
    const antall = Math.min(rader, hoyde - topp);
    // Tar med raden over, som forskjellen regnes fra.
    const over = topp === 0 ? 0 : 1;
    const { data } = ctx.getImageData(0, topp - over, bredde, antall + over);
    const ut = new Uint8Array(rad * antall);
    const linje = bredde * 4;
    kanaler.forEach((kanal, k) => {
      for (let y = 0; y < antall; y++) {
        let i = (y + over) * linje + kanal;
        let o = y * rad + 1 + k;
        // Forskjellen fra raden over er oftest null i et skjermbilde, og komprimeres svært godt.
        const harOver = y + over > 0;
        for (let x = 0; x < bredde; x++, i += 4, o += kanaler.length) {
          ut[o] = (data[i] as number) - (harOver ? (data[i - linje] as number) : 0);
        }
      }
    });
    for (let y = 0; y < antall; y++) ut[y * rad] = FORSKJELL_FRA_RADEN_OVER;
    await skriver.write(ut);
    await pust();
  }
  await skriver.close();
  return new Uint8Array(await ferdig);
}
