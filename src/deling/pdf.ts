import {
  appendBezierCurve,
  beginText,
  clip,
  closePath,
  concatTransformationMatrix,
  drawObject,
  endPath,
  endText,
  fill,
  fillAndStroke,
  LineCapStyle,
  LineJoinStyle,
  lineTo,
  moveTo,
  PDFArray,
  PDFDocument,
  type PDFFont,
  PDFHexString,
  type PDFName,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  type PDFPage,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  setFillingRgbColor,
  setFontAndSize,
  setGraphicsState,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  setTextMatrix,
  stroke,
} from '@cantoo/pdf-lib';
import * as fontkit from 'fontkit';
import { type Fontsett, fontnavn, SKRIFTTREKK } from '../gjengivelse/fonter';
import type { Ark } from '../gjengivelse/ombryting';
import type { Banesteg, Tegneelement } from '../gjengivelse/tegneelement';
import type { Delingsbilde, Delingsgrunnlag } from './klargjoring';

type Tekstelement = Extract<Tegneelement, { type: 'tekst' }>;

/** Tegner arkene fra ombrytingen. Tekst blir tekst, figurer blir vektorer, bilder er de klargjorte. */
export async function lagPdf(grunnlag: Delingsgrunnlag, fonter: Fontsett): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(grunnlag.dokument.tittel || 'Uten tittel', { showInWindowTitleBar: true });
  pdf.setLanguage('nb-NO');
  pdf.setCreator('ScreenComm');
  pdf.setProducer('ScreenComm');

  const ressurser = await byggInn(pdf, grunnlag, fonter);
  for (const ark of grunnlag.ombryting.ark) {
    const side = pdf.addPage([ark.bredde, ark.hoyde]);
    new Sidetegner(side, ressurser, fonter).tegn(ark);
  }
  return pdf.save();
}

interface Ressurser {
  fonter: Map<string, PDFFont>;
  bilder: Map<
    Tegneelement,
    { ref: ReturnType<PDFDocument['context']['register']>; maal: Delingsbilde['maal'] }
  >;
}

async function byggInn(
  pdf: PDFDocument,
  { ombryting, bilde }: Delingsgrunnlag,
  fontsett: Fontsett,
): Promise<Ressurser> {
  const ressurser: Ressurser = { fonter: new Map(), bilder: new Map() };
  const besok = async (elementer: readonly Tegneelement[]): Promise<void> => {
    for (const e of elementer) {
      if (e.type === 'gruppe') await besok(e.elementer);
      else if (e.type === 'tekst') {
        const navn = fontnavn(e.skrift);
        if (!ressurser.fonter.has(navn)) {
          const valg = { subset: true, features: { ...SKRIFTTREKK } };
          ressurser.fonter.set(navn, await pdf.embedFont(fontsett.bytes(navn), valg));
        }
      } else if (e.type === 'bilde') {
        const klart = bilde(e);
        if (klart) {
          ressurser.bilder.set(e, {
            ref: await byggInnBilde(pdf, klart.piksler),
            maal: klart.maal,
          });
        }
      }
    }
  };
  for (const ark of ombryting.ark) await besok(ark.elementer);
  return ressurser;
}

/** Tapsfritt, med nettleserens egen komprimering. Raskt nok til mange store skjermbilder. */
async function byggInnBilde(pdf: PDFDocument, { data, width, height }: ImageData) {
  const rad = width * 3;
  const ut = new Uint8Array((rad + 1) * height);
  for (let y = 0, i = 0, o = 0; y < height; y++) {
    // Forskjellen fra raden over er oftest null i et skjermbilde, og komprimeres svært godt.
    ut[o++] = 2;
    for (let x = 0; x < width; x++, i += 4) {
      for (let k = 0; k < 3; k++) {
        const over = y === 0 ? 0 : (data[i + k - width * 4] as number);
        ut[o++] = (data[i + k] as number) - over;
      }
    }
  }
  const pakket = new Blob([ut]).stream().pipeThrough(new CompressionStream('deflate'));
  const innhold = new Uint8Array(await new Response(pakket).arrayBuffer());
  return pdf.context.register(
    pdf.context.stream(innhold, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: width,
      Height: height,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Filter: 'FlateDecode',
      DecodeParms: { Predictor: 15, Colors: 3, BitsPerComponent: 8, Columns: width },
    }),
  );
}

const rgb = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

class Sidetegner {
  readonly #fontnavn = new Map<string, PDFName>();
  readonly #dekkevner = new Map<number, PDFName>();

  constructor(
    private readonly side: PDFPage,
    private readonly ressurser: Ressurser,
    private readonly fontsett: Fontsett,
  ) {}

  tegn(ark: Ark) {
    // PDF regner oppover fra bunnen. Snu én gang her, så resten er likt som på skjermen.
    this.#ops(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, -1, 0, ark.hoyde));
    this.#ops(setLineCap(LineCapStyle.Round), setLineJoin(LineJoinStyle.Round));
    ark.elementer.forEach((e) => {
      this.#element(e);
    });
    this.#ops(popGraphicsState());
  }

  #ops(...ops: PDFOperator[]) {
    this.side.pushOperators(...ops);
  }

  #element(e: Tegneelement) {
    if (e.type === 'gruppe') {
      const { skala, dx, dy } = e.avbildning;
      this.#ops(pushGraphicsState(), concatTransformationMatrix(skala, 0, 0, skala, dx, dy));
      if (e.klipp) {
        const { x, y, bredde, hoyde } = e.klipp;
        this.#ops(rectangle(x, y, bredde, hoyde), clip(), endPath());
      }
      e.elementer.forEach((barn) => {
        this.#element(barn);
      });
      this.#ops(popGraphicsState());
      return;
    }
    this.#ops(pushGraphicsState());
    if (e.dekkevne < 1) this.#ops(setGraphicsState(this.#dekkevne(e.dekkevne)));
    if (e.type === 'tekst') this.#tekst(e);
    else if (e.type === 'bilde') this.#bilde(e);
    else this.#bane(e);
    this.#ops(popGraphicsState());
  }

  #dekkevne(verdi: number): PDFName {
    let navn = this.#dekkevner.get(verdi);
    if (!navn) {
      const tilstand = this.side.doc.context.obj({ Type: 'ExtGState', ca: verdi, CA: verdi });
      navn = this.side.node.newExtGState('Gs', tilstand);
      this.#dekkevner.set(verdi, navn);
    }
    return navn;
  }

  #bane(e: Extract<Tegneelement, { type: 'bane' }>) {
    if (e.fyll) this.#ops(setFillingRgbColor(...rgb(e.fyll)));
    if (e.strek) {
      this.#ops(setStrokingRgbColor(...rgb(e.strek.farge)), setLineWidth(e.strek.tykkelse));
    }
    this.#ops(...e.steg.map(baneoperator));
    this.#ops(e.fyll && e.strek ? fillAndStroke() : e.fyll ? fill() : stroke());
  }

  #bilde(e: Tegneelement) {
    const bilde = this.ressurser.bilder.get(e);
    if (!bilde) return;
    const { x, y, bredde, hoyde } = bilde.maal;
    const navn = this.side.node.newXObject('Bilde', bilde.ref);
    this.#ops(concatTransformationMatrix(bredde, 0, 0, -hoyde, x, y + hoyde), drawObject(navn));
  }

  #tekst(e: Tekstelement) {
    const snitt = fontnavn(e.skrift);
    const font = this.ressurser.fonter.get(snitt);
    if (!font) throw new Error(`Fonten ${snitt} er ikke bygget inn`);
    let navn = this.#fontnavn.get(snitt);
    if (!navn) {
      navn = this.side.node.newFontDictionary('F', font.ref);
      this.#fontnavn.set(snitt, navn);
    }
    this.#ops(
      setFillingRgbColor(...rgb(e.farge)),
      beginText(),
      setFontAndSize(navn, e.skrift.storrelse),
      setTextMatrix(1, 0, 0, -1, e.x, e.y),
      PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [this.#glyfer(e, font, snitt)]),
      endText(),
    );
  }

  /** Tegnene med samme knipning og sperring som ble brukt da linjen ble målt. */
  #glyfer({ tekst, skrift }: Tekstelement, pdffont: PDFFont, snitt: string): PDFArray {
    const font = this.fontsett.font(snitt);
    const { glyphs, positions } = font.layout(tekst, SKRIFTTREKK);
    const koder = pdffont.encodeText(tekst).asString();
    const liste = PDFArray.withContext(this.side.doc.context);
    let samlet = '';
    glyphs.forEach((glyf, i) => {
      samlet += koder.slice(i * 4, i * 4 + 4);
      const knipning = (glyf.advanceWidth - (positions[i]?.xAdvance ?? 0)) / font.unitsPerEm;
      const justering = (knipning - skrift.sperring) * 1000;
      if (Math.abs(justering) > 0.01 && i < glyphs.length - 1) {
        liste.push(PDFHexString.of(samlet));
        liste.push(PDFNumber.of(justering));
        samlet = '';
      }
    });
    liste.push(PDFHexString.of(samlet));
    return liste;
  }
}

function baneoperator(steg: Banesteg): PDFOperator {
  switch (steg[0]) {
    case 'M':
      return moveTo(steg[1], steg[2]);
    case 'L':
      return lineTo(steg[1], steg[2]);
    case 'C':
      return appendBezierCurve(steg[1], steg[2], steg[3], steg[4], steg[5], steg[6]);
    case 'Z':
      return closePath();
  }
}
