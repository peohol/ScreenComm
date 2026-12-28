import type { PDFDocument, PDFRef } from '@cantoo/pdf-lib';
import type { Skrift } from '../gjengivelse/fonter';
import { tegnFremmed } from './fremmedtegn';
import { byggInnBilde } from './pdfbilde';

/** Én byte per tegn i en slik skrift, og kode 0 er målestokken. */
const PER_SKRIFT = 255;
const ENHETER = 1000;
/**
 * Aldri vist. Lesere som bygger på Poppler, anslår skriftstørrelsen fra bredden av «m». Uten den
 * havner emoji på en egen linje når teksten kopieres.
 */
const MAALESTOKK: Fremmedglyf = {
  bilde: null,
  prosedyre: '600 0 d0',
  bredde: 600,
  tekst: ' ',
  boks: [0, 0, 600, 0],
};

interface Fremmedglyf {
  bilde: PDFRef | null;
  prosedyre: string;
  bredde: number;
  tekst: string;
  /** Venstre, bunn, høyre og topp av det som tegnes. */
  boks: readonly [number, number, number, number];
}

export interface Fremmedkode {
  skrift: number;
  /** Koden som vises, i heksadesimal. */
  hex: string;
}

/**
 * Tegn som ingen av fontene har, for eksempel emoji. De blir små bilder i en egen PDF-skrift, så de
 * ser ut som på skjermen og likevel kan markeres, søkes i og kopieres.
 */
export class Fremmedskrifter {
  readonly #glyfer: Fremmedglyf[] = [];
  readonly #koder = new Map<string, Fremmedkode>();
  readonly #refer: PDFRef[] = [];

  constructor(private readonly pdf: PDFDocument) {}

  static #nokkel = (tekst: string, { familie, vekt, kursiv, sperring }: Skrift, farge: string) =>
    [familie, vekt, kursiv, sperring, farge, tekst].join('\0');

  /** `bredde` er andelen av skriftstørrelsen teksten tar på linjen. */
  async leggTil(tekst: string, skrift: Skrift, farge: string, bredde: number): Promise<void> {
    const nokkel = Fremmedskrifter.#nokkel(tekst, skrift, farge);
    if (this.#koder.has(nokkel)) return;
    const nr = this.#glyfer.length;
    const kode = (nr % PER_SKRIFT) + 1;
    this.#koder.set(nokkel, {
      skrift: Math.floor(nr / PER_SKRIFT),
      hex: kode.toString(16).padStart(2, '0'),
    });
    const tegning = tegnFremmed(tekst, skrift, farge);
    const w = tall(bredde * ENHETER);
    const glyf: Fremmedglyf = {
      bilde: null,
      prosedyre: `${w} 0 d0`,
      bredde: w,
      tekst,
      boks: [0, 0, w, 0],
    };
    this.#glyfer.push(glyf);
    if (!tegning) return;
    glyf.bilde = await byggInnBilde(this.pdf, tegning.flate, true);
    const [b, h] = [tall(tegning.bredde * ENHETER), tall(tegning.hoyde * ENHETER)];
    const [x, y] = [tall(tegning.x * ENHETER), tall(-tegning.y * ENHETER - h)];
    glyf.boks = [x, y, x + b, y + h];
    glyf.prosedyre += ` q ${b} 0 0 ${h} ${x} ${y} cm /B${kode} Do Q`;
  }

  /** Kalles når alle tegn er lagt til, og før sidene tegnes. */
  ferdigstill(): void {
    const { context } = this.pdf;
    for (let fra = 0; fra < this.#glyfer.length; fra += PER_SKRIFT) {
      const glyfer = [MAALESTOKK, ...this.#glyfer.slice(fra, fra + PER_SKRIFT)];
      const navn = (i: number) => (i === 0 ? 'm' : `g${i}`);
      this.#refer.push(
        context.register(
          context.obj({
            Type: 'Font',
            Subtype: 'Type3',
            FontBBox: ([Math.min, Math.min, Math.max, Math.max] as const).map((ytterst, i) =>
              ytterst(...glyfer.map((g) => g.boks[i] as number)),
            ),
            FontMatrix: [1 / ENHETER, 0, 0, 1 / ENHETER, 0, 0],
            FirstChar: 0,
            LastChar: glyfer.length - 1,
            Widths: glyfer.map((g) => g.bredde),
            Encoding: { Type: 'Encoding', Differences: [0, ...glyfer.map((_, i) => navn(i))] },
            CharProcs: Object.fromEntries(
              glyfer.map((g, i) => [navn(i), context.register(context.flateStream(g.prosedyre))]),
            ),
            Resources: {
              XObject: Object.fromEntries(
                glyfer.flatMap((g, i) => (g.bilde ? [[`B${i}`, g.bilde]] : [])),
              ),
            },
            ToUnicode: context.register(context.flateStream(tilUnicode(glyfer))),
          }),
        ),
      );
    }
  }

  kode(tekst: string, skrift: Skrift, farge: string): Fremmedkode {
    const kode = this.#koder.get(Fremmedskrifter.#nokkel(tekst, skrift, farge));
    if (!kode) throw new Error('Et tegn er ikke bygget inn');
    return kode;
  }

  ref(skrift: number): PDFRef {
    const ref = this.#refer[skrift];
    if (!ref) throw new Error('Skriften er ikke bygget inn');
    return ref;
  }
}

const tall = (v: number) => Math.round(v * 100) / 100;

/** Tabellen som gjør kodene om til tekst igjen ved søk og kopiering. */
function tilUnicode(glyfer: readonly Fremmedglyf[]): string {
  const hex = (tekst: string) =>
    Array.from({ length: tekst.length }, (_, i) =>
      tekst.charCodeAt(i).toString(16).padStart(4, '0'),
    ).join('');
  const linjer = glyfer.map((g, i) => `<${i.toString(16).padStart(2, '0')}> <${hex(g.tekst)}>`);
  const bolker = Array.from({ length: Math.ceil(linjer.length / 100) }, (_, i) =>
    linjer.slice(i * 100, (i + 1) * 100),
  );
  return [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<00> <ff>',
    'endcodespacerange',
    ...bolker.flatMap((b) => [`${b.length} beginbfchar`, ...b, 'endbfchar']),
    'endcmap',
    'CMapName currentdict /CMap defineresource pop',
    'end',
    'end',
  ].join('\n');
}
