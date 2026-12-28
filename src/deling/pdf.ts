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
  type PDFObject,
  PDFOperator,
  PDFOperatorNames,
  type PDFPage,
  type PDFRef,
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
import { visningstittel } from '../dokument/tittel';
import { SKRIFTTREKK } from '../gjengivelse/fonter';
import type { Ark } from '../gjengivelse/ombryting';
import type { Banesteg, Bildeelement, Tegneelement } from '../gjengivelse/tegneelement';
import type { Plassertglyf, Tekstmaaler } from '../gjengivelse/tekstmaal';
import type { Delingsbilde, Delingsgrunnlag } from './klargjoring';
import { byggInnBilde } from './pdfbilde';
import { pust } from './pust';
import { Fremmedskrifter } from './type3';

type Tekstelement = Extract<Tegneelement, { type: 'tekst' }>;

/** Tegner arkene fra ombrytingen. Tekst blir tekst, figurer blir vektorer, bilder er de klargjorte. */
export async function lagPdf(grunnlag: Delingsgrunnlag, maaler: Tekstmaaler): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(visningstittel(grunnlag.dokument), { showInWindowTitleBar: true });
  pdf.setLanguage('nb-NO');
  pdf.setCreator('ScreenComm');
  pdf.setProducer('ScreenComm');

  const ressurser = await byggInn(pdf, grunnlag, maaler);
  for (const ark of grunnlag.ombryting.ark) {
    const side = pdf.addPage([ark.bredde, ark.hoyde]);
    new Sidetegner(side, ressurser, maaler).tegn(ark);
    await pust();
  }
  return pdf.save();
}

interface Ressurser {
  fonter: Map<string, PDFFont>;
  fremmede: Fremmedskrifter;
  bilder: Map<Tegneelement, { ref: PDFRef; maal: Delingsbilde['maal'] }>;
}

async function byggInn(
  pdf: PDFDocument,
  { ombryting, bilde }: Delingsgrunnlag,
  maaler: Tekstmaaler,
): Promise<Ressurser> {
  const ressurser: Ressurser = {
    fonter: new Map(),
    fremmede: new Fremmedskrifter(pdf),
    bilder: new Map(),
  };
  for (const e of ombryting.ark.flatMap((ark) => tekstOgBilder(ark.elementer))) {
    if (e.type === 'bilde') {
      const klart = await bilde(e);
      if (!klart) continue;
      const ref = await byggInnBilde(pdf, klart.flate);
      ressurser.bilder.set(e, { ref, maal: klart.maal });
      continue;
    }
    await pust();
    for (const lop of maaler.plasser(e.tekst, { ...e.skrift, storrelse: 1 }).lop) {
      if (lop.snitt === null) {
        await ressurser.fremmede.leggTil(lop.tekst, e.skrift, e.farge, lop.bredde);
      } else if (!ressurser.fonter.has(lop.snitt)) {
        const valg = { subset: true, features: { ...SKRIFTTREKK } };
        const bytes = maaler.fonter.bytes(lop.snitt);
        ressurser.fonter.set(lop.snitt, await pdf.embedFont(bytes, valg));
      }
    }
  }
  ressurser.fremmede.ferdigstill();
  return ressurser;
}

const tekstOgBilder = (elementer: readonly Tegneelement[]): (Tekstelement | Bildeelement)[] =>
  elementer.flatMap((e) =>
    e.type === 'gruppe' ? tekstOgBilder(e.elementer) : e.type === 'bane' ? [] : [e],
  );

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
    private readonly maaler: Tekstmaaler,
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

  #tekst({ tekst, skrift, farge, x, y }: Tekstelement) {
    this.#ops(setFillingRgbColor(...rgb(farge)), beginText());
    for (const lop of this.maaler.plasser(tekst, skrift).lop) {
      if (lop.snitt === null) {
        const kode = this.ressurser.fremmede.kode(lop.tekst, skrift, farge);
        const ref = this.ressurser.fremmede.ref(kode.skrift);
        this.#vis(`fremmed-${kode.skrift}`, ref, skrift.storrelse, x + lop.x, y, [
          PDFHexString.of(kode.hex),
        ]);
      } else {
        const font = this.ressurser.fonter.get(lop.snitt);
        if (!font) throw new Error(`Fonten ${lop.snitt} er ikke bygget inn`);
        const koder = font.encodeText(lop.tekst).asString();
        const biter = glyfkoder(lop.glyfer, koder, skrift.storrelse);
        this.#vis(lop.snitt, font.ref, skrift.storrelse, x + lop.x, y, biter);
      }
    }
    this.#ops(endText());
  }

  #vis(
    nokkel: string,
    font: PDFRef,
    storrelse: number,
    x: number,
    y: number,
    biter: readonly PDFObject[],
  ) {
    let navn = this.#fontnavn.get(nokkel);
    if (!navn) {
      navn = this.side.node.newFontDictionary('F', font);
      this.#fontnavn.set(nokkel, navn);
    }
    const liste = PDFArray.withContext(this.side.doc.context);
    for (const bit of biter) liste.push(bit);
    this.#ops(
      setFontAndSize(navn, storrelse),
      setTextMatrix(1, 0, 0, -1, x, y),
      PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [liste]),
    );
  }
}

/** Tegnene med samme knipning og sperring som da linjen ble målt. */
function glyfkoder(glyfer: readonly Plassertglyf[], koder: string, storrelse: number): PDFObject[] {
  const liste: PDFObject[] = [];
  let samlet = '';
  glyfer.forEach(({ naturlig, frem }, i) => {
    samlet += koder.slice(i * 4, i * 4 + 4);
    const justering = ((naturlig - frem) / storrelse) * 1000;
    if (Math.abs(justering) > 0.01 && i < glyfer.length - 1) {
      liste.push(PDFHexString.of(samlet), PDFNumber.of(justering));
      samlet = '';
    }
  });
  return [...liste, PDFHexString.of(samlet)];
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
