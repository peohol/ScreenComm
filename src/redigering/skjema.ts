import { type MarkSpec, type Node, type NodeSpec, Schema } from 'prosemirror-model';
import type { Illustrasjon, Sideretning, Tekstblokk, Tekststil } from '../dokument/skjema';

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

/** Nivået og typen til et listepunkt i innlimt HTML, der lister er nøstet. */
function listeAv(li: HTMLElement): Tekstblokk['liste'] {
  let niva = -1;
  for (let e = li.parentElement; e; e = e.parentElement) if (/^(UL|OL)$/.test(e.tagName)) niva++;
  const type = li.parentElement?.tagName === 'OL' ? 'nummer' : 'punkt';
  return { type, niva: Math.min(8, Math.max(0, niva)) };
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
      {
        tag: 'p',
        getAttrs: (p) => {
          const { liste, niva } = p.dataset;
          return avsnitt(
            'brodtekst',
            liste === 'punkt' || liste === 'nummer'
              ? { type: liste, niva: Number(niva) || 0 }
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
    draggable: true,
    attrs: { data: {} },
    // Uten parseDOM: bilder kommer bare inn gjennom innsettingen, aldri fra innlimt HTML.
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

const marks = {
  farge: {
    attrs: { verdi: {} },
    parseDOM: [{ tag: 'span[data-farge]', getAttrs: (e) => ({ verdi: e.dataset.farge }) }],
    toDOM: (m) => ['span', { 'data-farge': m.attrs.verdi, style: `color:${m.attrs.verdi}` }, 0],
  },
  utheving: {
    attrs: { verdi: {} },
    parseDOM: [{ tag: 'mark[data-farge]', getAttrs: (e) => ({ verdi: e.dataset.farge }) }],
    toDOM: (m) => [
      'mark',
      { 'data-farge': m.attrs.verdi, style: `background:${m.attrs.verdi}` },
      0,
    ],
  },
  fet: {
    parseDOM: [{ tag: 'strong' }, { tag: 'b' }, { style: 'font-weight=bold' }],
    toDOM: () => ['strong', 0],
  },
  kursiv: {
    parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }],
    toDOM: () => ['em', 0],
  },
  gjennomstreket: {
    parseDOM: [{ tag: 's' }, { tag: 'del' }, { style: 'text-decoration=line-through' }],
    toDOM: () => ['s', 0],
  },
  kode: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
} satisfies Record<string, MarkSpec>;

export const skjema = new Schema<keyof typeof nodes, keyof typeof marks>({ nodes, marks });

export const erIllustrasjon = (node: Node | null | undefined): node is Node =>
  node?.type === skjema.nodes.illustrasjon;

export const illustrasjonI = (node: Node): Illustrasjon => node.attrs.data;
