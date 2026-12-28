import type { PDFDocument, PDFRef } from '@cantoo/pdf-lib';
import { pust } from './pust';

/** Lite nok til at én omgang aldri merkes, også for store bilder. */
const RADER_PER_OMGANG = 256;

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
  for (let topp = 0; topp < hoyde; topp += RADER_PER_OMGANG) {
    const antall = Math.min(RADER_PER_OMGANG, hoyde - topp);
    // Tar med raden over, som forskjellen regnes fra.
    const over = topp === 0 ? 0 : 1;
    const { data } = ctx.getImageData(0, topp - over, bredde, antall + over);
    const ut = new Uint8Array(rad * antall);
    let i = over * bredde * 4;
    let o = 0;
    for (let y = 0; y < antall; y++) {
      // Forskjellen fra raden over er oftest null i et skjermbilde, og komprimeres svært godt.
      ut[o++] = 2;
      for (let x = 0; x < bredde; x++, i += 4) {
        for (const k of kanaler) {
          const forrige = i + k - bredde * 4;
          ut[o++] = (data[i + k] as number) - (forrige < 0 ? 0 : (data[forrige] as number));
        }
      }
    }
    await skriver.write(ut);
    await pust();
  }
  await skriver.close();
  return new Uint8Array(await ferdig);
}
