import { inflateSync } from 'node:zlib';
import { PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import type { Page } from '@playwright/test';
import { getDocument, OPS, Util } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { Dokument, Rekt } from '../dokument/skjema';
import type { Provebilde } from './benk';

const BENK = '/src/test/benk.tsx';

/** Kjører eksporten i nettleseren og gir den ferdige filen tilbake til testen. */
export async function lagTestPdf(
  page: Page,
  dokument: Dokument,
  bilde: Provebilde = 'rutenett',
): Promise<Uint8Array> {
  await page.goto('/');
  const base64 = await page.evaluate(
    async ([benk, dokument, bilde]) => {
      const { pdfAv } = await import(/* @vite-ignore */ benk);
      const bytes: Uint8Array = await pdfAv(dokument, bilde);
      return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
    },
    [BENK, dokument, bilde] as const,
  );
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

/** Fargene som finnes i forhåndsvisningen. */
export async function lesVisning(
  page: Page,
  dokument: Dokument,
  bilde: Provebilde,
): Promise<string[]> {
  await page.goto('/');
  return page.evaluate(
    async ([benk, dokument, bilde]) =>
      (await import(/* @vite-ignore */ benk)).fargerIVisningen(dokument, bilde),
    [BENK, dokument, bilde] as const,
  );
}

/**
 * Alle fargebilder som er lagret i PDF-en, også dem ingen side viser. Pakkes ut uten bruk av koden
 * som skrev dem.
 */
export async function lesBildeobjekter(
  data: Uint8Array,
): Promise<{ bredde: number; hoyde: number; farger: Set<string> }[]> {
  const pdf = await PDFDocument.load(data);
  return pdf.context.enumerateIndirectObjects().flatMap(([, objekt]) => {
    if (!(objekt instanceof PDFRawStream)) return [];
    const felt = (navn: string) => objekt.dict.get(PDFName.of(navn))?.toString();
    if (felt('Subtype') !== '/Image' || felt('ColorSpace') !== '/DeviceRGB') return [];
    const [bredde, hoyde] = [Number(felt('Width')), Number(felt('Height'))];
    const raa = inflateSync(objekt.getContents());
    const rad = bredde * 3 + 1;
    const farger = new Set<string>();
    for (let y = 0; y < hoyde; y++) {
      for (let i = 1; i < rad; i++) {
        const over = y === 0 ? 0 : (raa[(y - 1) * rad + i] as number);
        raa[y * rad + i] = (raa[y * rad + i] as number) + over;
      }
      for (let i = 1; i < rad; i += 3) {
        farger.add(`#${raa.toString('hex', y * rad + i, y * rad + i + 3)}`);
      }
    }
    return [{ bredde, hoyde, farger }];
  });
}

/** Viser dokumentet i redigeringsflaten. Redaktøren ligger på `window.redaktor`. */
export async function visTestdokument(page: Page, dokument: Dokument): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    async ([benk, dokument]) => {
      const { visDokument } = await import(/* @vite-ignore */ benk);
      Object.assign(window, { redaktor: await visDokument(dokument) });
    },
    [BENK, dokument] as const,
  );
  await page.locator('.dokument').waitFor();
}

/** Åpner eksportvinduet for dokumentet. */
export async function visTesteksport(
  page: Page,
  dokument: Dokument,
  bilde: Provebilde = 'rutenett',
): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    async ([benk, dokument, bilde]) =>
      (await import(/* @vite-ignore */ benk)).visEksport(dokument, bilde),
    [BENK, dokument, bilde] as const,
  );
  await page.getByRole('dialog').waitFor();
}

export interface LestSide {
  bredde: number;
  hoyde: number;
  tekst: string;
  /** Hvert tekststykke med venstre kant og grunnlinje, i punkt fra øvre venstre hjørne. */
  stykker: { tekst: string; x: number; y: number }[];
  antallBaner: number;
  /** Rå piksler for bildene på siden, i tegnerekkefølge, og flaten de dekker på arket. */
  bilder: { bredde: number; hoyde: number; data: Uint8ClampedArray; flate: Rekt }[];
}

/** Åpner en ferdig PDF i en uavhengig leser (PDF.js) og henter ut det en mottaker kan se. */
export async function lesPdf(data: Uint8Array): Promise<LestSide[]> {
  const pdf = await getDocument({ data: data.slice(), verbosity: 0 }).promise;
  const sider: LestSide[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const side = await pdf.getPage(n);
    const { width, height } = side.getViewport({ scale: 1 });
    const innhold = await side.getTextContent();
    const stykker = innhold.items.flatMap((i) =>
      'str' in i ? [{ tekst: i.str, x: i.transform[4], y: height - i.transform[5] }] : [],
    );
    const { fnArray, argsArray } = await side.getOperatorList();
    const bilder: LestSide['bilder'] = [];
    const lagret: number[][] = [];
    let matrise = [1, 0, 0, 1, 0, 0];
    fnArray.forEach((fn, i) => {
      if (fn === OPS.save) lagret.push(matrise);
      else if (fn === OPS.restore) matrise = lagret.pop() ?? matrise;
      else if (fn === OPS.transform) matrise = Util.transform(matrise, argsArray[i]);
      else if (fn === OPS.paintImageXObject) {
        const { width: bredde, height: hoyde, data } = side.objs.get(argsArray[i][0]);
        // Et bilde dekker alltid enhetskvadratet i PDF, og y regnes nedenfra.
        const [b = 0, , , h = 0, x = 0, y = 0] = matrise;
        bilder.push({
          bredde,
          hoyde,
          data,
          flate: { x, y: height - y - h, bredde: b, hoyde: h },
        });
      }
    });
    sider.push({
      bredde: width,
      hoyde: height,
      tekst: stykker.map((s) => s.tekst).join(''),
      stykker,
      antallBaner: fnArray.filter((fn) => fn === OPS.constructPath).length,
      bilder,
    });
  }
  return sider;
}

/** Legger et skjermbilde på utklippstavlen slik nettleseren gjør det, og limer inn. */
export const limInnBilde = (page: Page, bredde: number, hoyde: number, farge = '#336699') =>
  page.evaluate(
    async ([bredde, hoyde, farge]) => {
      const flate = new OffscreenCanvas(bredde, hoyde);
      const ctx = flate.getContext('2d') as OffscreenCanvasRenderingContext2D;
      ctx.fillStyle = farge;
      ctx.fillRect(0, 0, bredde, hoyde);
      const data = new DataTransfer();
      data.items.add(new File([await flate.convertToBlob()], 'image.png', { type: 'image/png' }));
      document.activeElement?.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      );
    },
    [bredde, hoyde, farge] as const,
  );
