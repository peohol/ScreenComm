import { type MarkSpec, type Node, type NodeSpec, Schema } from 'prosemirror-model';
import { is } from 'valibot';
import { uthevinger } from '../design/dokumentstil';
import {
  fargeSkjema,
  type Illustrasjon,
  type Sideretning,
  type Tekstblokk,
  type Tekststil,
} from '../dokument/skjema';

const TAGG: Record<Tekststil, string> = {
  brodtekst: 'p',
  overskrift1: 'h1',
  overskrift2: 'h2',
  overskrift3: 'h3',
  kode: 'pre',
};

export interface Avsnittsattributter {
  stil: Tekststil;
  liste: Tekstblokk['liste'];
}

const avsnitt = (stil: Tekststil, liste: Tekstblokk['liste'] = null): Avsnittsattributter => ({
  stil,
  liste,
});

/** Det dypeste nivået et listepunkt kan ha. Må stemme med dokument/skjema.ts. */
export const MAKSNIVA = 8;
const lovligNiva = (niva: number) => Math.min(MAKSNIVA, Math.max(0, Math.trunc(niva) || 0));

/** Nivået og typen til et listepunkt i innlimt HTML, der lister er nøstet. */
function listeAv(li: HTMLElement): Tekstblokk['liste'] {
  let niva = -1;
  for (let e = li.parentElement; e; e = e.parentElement) if (/^(UL|OL)$/.test(e.tagName)) niva++;
  const type = li.parentElement?.tagName === 'OL' ? 'nummer' : 'punkt';
  return { type, niva: lovligNiva(niva) };
}

const nodes = {
  doc: {
    content: 'blokk+',
    attrs: { tittel: { default: '' }, retning: { default: 'staende' satisfies Sideretning } },
  },
  avsnitt: {
    group: 'blokk',
    content: 'inline*',
    attrs: { stil: { default: 'brodtekst' }, liste: { default: null } },
    parseDOM: [
      { tag: 'h1', attrs: avsnitt('overskrift1') },
      { tag: 'h2', attrs: avsnitt('overskrift2') },
      { tag: 'h3, h4, h5, h6', attrs: avsnitt('overskrift3') },
      { tag: 'pre', attrs: avsnitt('kode'), preserveWhitespace: 'full' },
      { tag: 'li > p:first-child', skip: true, priority: 60 },
      { tag: 'li', getAttrs: (li) => avsnitt('brodtekst', listeAv(li)) },
      // Tabellrader fra regneark og nettsider. Cellene skilles i tekstutklipp.ts.
      { tag: 'tr', attrs: avsnitt('brodtekst') },
      {
        tag: 'p',
        getAttrs: (p) => {
          const { liste, niva } = p.dataset;
          return avsnitt(
            'brodtekst',
            liste === 'punkt' || liste === 'nummer'
              ? { type: liste, niva: lovligNiva(Number(niva)) }
              : null,
          );
        },
      },
    ],
    toDOM: (node) => {
      const { stil, liste } = node.attrs as Avsnittsattributter;
      const data = liste ? { 'data-liste': liste.type, 'data-niva': String(liste.niva) } : {};
      return [TAGG[stil], data, 0];
    },
  },
  /** Hele illustrasjonen er én uforanderlig verdi. Endre den bare med `illustrasjonsendring`. */
  illustrasjon: {
    group: 'blokk',
    atom: true,
    selectable: true,
    attrs: { data: {} },
    // Uten parseDOM: fremmed HTML kan aldri lage illustrasjoner. Se utklipp.ts for kopiering.
    toDOM: () => ['figure', { 'data-illustrasjon': '' }],
  },
  sideskift: {
    group: 'blokk',
    atom: true,
    selectable: true,
    attrs: { retning: { default: 'staende' satisfies Sideretning } },
    toDOM: () => ['hr', { 'data-sideskift': '' }],
  },
  text: { group: 'inline' },
  linjeskift: {
    group: 'inline',
    inline: true,
    selectable: false,
    leafText: () => '\n',
    parseDOM: [{ tag: 'br' }],
    toDOM: () => ['br'],
  },
} satisfies Record<string, NodeSpec>;

/**
 * Bare farger ScreenComm selv har satt, godtas. Farger fra andre sider kan være usynlige på arket,
 * for eksempel hvit tekst fra et mørkt nettsted.
 */
const egenFarge = ({ dataset: { farge } }: HTMLElement) =>
  is(fargeSkjema, farge) && { verdi: farge };

const marks = {
  farge: {
    attrs: { verdi: {} },
    parseDOM: [{ tag: 'span[data-farge]', getAttrs: egenFarge }],
    toDOM: (m) => ['span', { 'data-farge': m.attrs.verdi, style: `color:${m.attrs.verdi}` }, 0],
  },
  utheving: {
    attrs: { verdi: {} },
    parseDOM: [
      { tag: 'mark[data-farge]', getAttrs: egenFarge },
      { tag: 'mark', attrs: { verdi: uthevinger[0]?.verdi } },
    ],
    toDOM: (m) => [
      'mark',
      { 'data-farge': m.attrs.verdi, style: `background:${m.attrs.verdi}` },
      0,
    ],
  },
  fet: {
    parseDOM: [
      { tag: 'strong' },
      // Google Dokumenter pakker alt inn i en <b> som ikke er fet.
      { tag: 'b', getAttrs: (b) => !/^(normal|[1-5]00)$/.test(b.style.fontWeight) && null },
      { style: 'font-weight', getAttrs: (v) => /^(bold(er)?|[6-9]00)$/.test(v) && null },
    ],
    toDOM: () => ['strong', 0],
  },
  kursiv: {
    parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }],
    toDOM: () => ['em', 0],
  },
  gjennomstreket: {
    parseDOM: [
      { tag: 's' },
      { tag: 'del' },
      { style: 'text-decoration=line-through' },
      { style: 'text-decoration-line=line-through' },
    ],
    toDOM: () => ['s', 0],
  },
  kode: { code: true, parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
} satisfies Record<string, MarkSpec>;

export const skjema = new Schema<keyof typeof nodes, keyof typeof marks>({ nodes, marks });

export const erIllustrasjon = (node: Node | null | undefined): node is Node =>
  node?.type === skjema.nodes.illustrasjon;

export const illustrasjonI = (node: Node): Illustrasjon => node.attrs.data;
