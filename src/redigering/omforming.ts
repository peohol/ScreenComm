import type { Mark, Node } from 'prosemirror-model';
import type { Blokk, Dokument, Tekstbit, Tekstblokk } from '../dokument/skjema';
import { type Avsnittsattributter, illustrasjonI, skjema } from './skjema';

/** Den delen av dokumentet redigeringen eier. Id, revisjon og tidspunkter eies av lagringen. */
export type Innhold = Pick<Dokument, 'tittel' | 'retning' | 'blokker'>;

const FLAGG = ['fet', 'kursiv', 'gjennomstreket', 'kode'] as const;
const FARGER = ['farge', 'utheving'] as const;

export function tilNode({ tittel, retning, blokker }: Innhold): Node {
  return skjema.node('doc', { tittel, retning }, blokker.map(blokktilNode));
}

function blokktilNode(blokk: Blokk): Node {
  switch (blokk.type) {
    case 'illustrasjon':
      return skjema.node('illustrasjon', { data: blokk });
    case 'sideskift':
      return skjema.node('sideskift', { retning: blokk.retning });
    case 'tekst':
      return skjema.node(
        'avsnitt',
        { stil: blokk.stil, liste: blokk.liste } satisfies Avsnittsattributter,
        blokk.innhold.flatMap(bitTilNoder),
      );
  }
}

function bitTilNoder(bit: Tekstbit): Node[] {
  const merker: Mark[] = [
    ...FLAGG.filter((navn) => bit[navn]).map((navn) => skjema.mark(navn)),
    ...FARGER.filter((navn) => bit[navn]).map((navn) => skjema.mark(navn, { verdi: bit[navn] })),
  ];
  return bit.tekst
    .split('\n')
    .flatMap((linje, i) => [
      ...(i > 0 ? [skjema.node('linjeskift', null, undefined, merker)] : []),
      ...(linje ? [skjema.text(linje, merker)] : []),
    ]);
}

export const tilInnhold = (doc: Node): Innhold => ({
  tittel: doc.attrs.tittel,
  retning: doc.attrs.retning,
  blokker: doc.children.map(nodeTilBlokk),
});

const husket = new WeakMap<Node, Blokk>();

/** Uendrede noder gir samme blokkobjekt som sist, så ombryting og visning kan gjenbruke sitt. */
function nodeTilBlokk(node: Node): Blokk {
  let blokk = husket.get(node);
  if (!blokk) {
    blokk = lagBlokk(node);
    husket.set(node, blokk);
  }
  return blokk;
}

function lagBlokk(node: Node): Blokk {
  if (node.type === skjema.nodes.illustrasjon) return illustrasjonI(node);
  if (node.type === skjema.nodes.sideskift) {
    return { type: 'sideskift', retning: node.attrs.retning };
  }
  const { stil, liste } = node.attrs as Avsnittsattributter;
  const innhold: Tekstblokk['innhold'] = [];
  let forrige: readonly Mark[] | null = null;
  node.forEach((barn) => {
    const tekst = barn.isText ? (barn.text ?? '') : '\n';
    const siste = innhold.at(-1);
    if (siste && forrige && likeMerker(forrige, barn.marks)) siste.tekst += tekst;
    else innhold.push({ tekst, ...merkerTilFelt(barn.marks) });
    forrige = barn.marks;
  });
  return { type: 'tekst', stil, liste, innhold };
}

const likeMerker = (a: readonly Mark[], b: readonly Mark[]) =>
  a.length === b.length && a.every((m, i) => m.eq(b[i] as Mark));

const merkerTilFelt = (merker: readonly Mark[]): Omit<Tekstbit, 'tekst'> =>
  Object.fromEntries(merker.map((m) => [m.type.name, m.attrs.verdi ?? true]));
