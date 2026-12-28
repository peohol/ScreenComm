import { toggleMark } from 'prosemirror-commands';
import type { Mark, Node } from 'prosemirror-model';
import {
  type Command,
  type EditorState,
  NodeSelection,
  TextSelection,
  type Transaction,
} from 'prosemirror-state';
import type { Tekstblokk, Tekststil } from '../dokument/skjema';
import { type Avsnittsattributter, MAKSNIVA, skjema } from './skjema';

export type Listetype = NonNullable<Tekstblokk['liste']>['type'];
export type Tekstflagg = 'fet' | 'kursiv' | 'gjennomstreket' | 'kode';
export type Fargemerke = 'farge' | 'utheving';

interface Avsnitt extends Avsnittsattributter {
  pos: number;
  node: Node;
}

const somAvsnitt = (node: Node, pos: number): Avsnitt => ({
  ...(node.attrs as Avsnittsattributter),
  pos,
  node,
});

/** Avsnittet markøren står i, når ingenting er merket. */
function vedMarkoren({ selection }: EditorState): Avsnitt | null {
  if (!(selection instanceof TextSelection) || !selection.empty) return null;
  return somAvsnitt(selection.$from.parent, selection.$from.before());
}

/** Avsnittene utvalget dekker. Et utvalg som slutter helt først i et avsnitt, tar det ikke med. */
export function valgteAvsnitt({ doc, selection }: EditorState): Avsnitt[] {
  const { from, to, empty } = selection;
  const avsnitt: Avsnitt[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock && (empty || to > pos + 1 || from > pos)) {
      avsnitt.push(somAvsnitt(node, pos));
    }
    return false;
  });
  return avsnitt;
}

const like = (a: Avsnittsattributter, b: Avsnittsattributter) =>
  a.stil === b.stil && a.liste?.type === b.liste?.type && a.liste?.niva === b.liste?.niva;

/** Returnerer en endring bare når noe faktisk blir annerledes. */
function medAttributter(
  tr: Transaction,
  avsnitt: readonly Avsnitt[],
  endre: (a: Avsnitt) => Avsnittsattributter,
): Transaction | null {
  const endret = avsnitt
    .map((a) => ({ a, nye: endre(a) }))
    .filter(({ a, nye: { stil, liste } }) => {
      const ulik = !like(a, { stil, liste });
      if (ulik) tr.setNodeMarkup(a.pos, null, { stil, liste } satisfies Avsnittsattributter);
      return ulik;
    });
  return endret.length > 0 ? tr : null;
}

// --- Stil og lister ---

/** Stilen til utvalget, eller null når det har flere. */
export function gjeldendeStil(state: EditorState): Tekststil | null {
  const [forste, ...resten] = valgteAvsnitt(state);
  return forste && resten.every((a) => a.stil === forste.stil) ? forste.stil : null;
}

export const gjeldendeListe = (state: EditorState): Listetype | null => {
  const [forste, ...resten] = valgteAvsnitt(state);
  const type = forste?.liste?.type ?? null;
  return resten.every((a) => (a.liste?.type ?? null) === type) ? type : null;
};

/** Bare brødtekst kan stå i liste, så andre stiler avslutter den. */
export const settStil =
  (stil: Tekststil): Command =>
  (state, dispatch) => {
    const avsnitt = valgteAvsnitt(state);
    if (avsnitt.length === 0) return false;
    if (!dispatch) return true;
    if (stil === 'kode' && avsnitt.length > 1) {
      const samlet = samleSomKode(state, avsnitt);
      if (samlet) {
        dispatch(samlet);
        return true;
      }
    }
    const tr = medAttributter(state.tr, avsnitt, ({ liste }) => ({
      stil,
      liste: stil === 'brodtekst' ? liste : null,
    }));
    if (tr) dispatch(tr.scrollIntoView());
    return true;
  };

/** Flere avsnitt på rad blir linjer i ett kodeavsnitt. Null når noe annet står mellom dem. */
function samleSomKode(state: EditorState, avsnitt: readonly Avsnitt[]): Transaction | null {
  const sammenhengende = avsnitt.every(
    (a, i) =>
      i === 0 || a.pos === (avsnitt[i - 1]?.pos ?? 0) + (avsnitt[i - 1]?.node.nodeSize ?? 0),
  );
  const [forste] = avsnitt;
  if (!sammenhengende || !forste) return null;
  const { tr } = state;
  // Bakfra, så posisjonene foran fortsatt gjelder. Grensen mellom to avsnitt er to posisjoner.
  for (const { pos } of avsnitt.slice(1).reverse()) {
    tr.replaceWith(pos - 1, pos + 1, skjema.node('linjeskift'));
  }
  return tr.setNodeMarkup(forste.pos, null, {
    stil: 'kode',
    liste: null,
  } satisfies Avsnittsattributter);
}

export const veksleListe =
  (type: Listetype): Command =>
  (state, dispatch) => {
    const avsnitt = valgteAvsnitt(state);
    if (avsnitt.length === 0) return false;
    const av = avsnitt.every((a) => a.liste?.type === type);
    const tr = medAttributter(state.tr, avsnitt, ({ liste }) => ({
      stil: 'brodtekst',
      liste: av ? null : { type, niva: liste?.niva ?? 0 },
    }));
    if (tr) dispatch?.(tr.scrollIntoView());
    return true;
  };

/**
 * Flytter listepunktene i utvalget ett nivå inn (1) eller ut (-1). Et punkt kan ikke ligge mer
 * enn ett nivå under punktet foran, som også kan stå på den andre siden av et skjermbilde.
 */
export const flyttNiva =
  (steg: 1 | -1): Command =>
  (state, dispatch) => {
    const valgte = valgteAvsnitt(state).filter((a) => a.liste);
    const [forste] = valgte;
    if (!forste) return false;
    let over = -1;
    state.doc.nodesBetween(0, forste.pos, (node) => {
      if (node.isTextblock) over = (node.attrs as Avsnittsattributter).liste?.niva ?? -1;
      return false;
    });
    const tr = medAttributter(state.tr, valgte, ({ stil, liste }) => {
      if (!liste) return { stil, liste };
      const niva =
        steg < 0
          ? Math.max(0, liste.niva - 1)
          : Math.min(MAKSNIVA, Math.max(liste.niva, Math.min(liste.niva + 1, over + 1)));
      over = niva;
      return { stil, liste: { ...liste, niva } };
    });
    if (!tr) return false;
    dispatch?.(tr.scrollIntoView());
    return true;
  };

// --- Tegnformatering ---

/** Om hele utvalget har merket, eller om det neste tegnet får det. */
export function harFlagg({ selection, storedMarks, doc }: EditorState, navn: Tekstflagg): boolean {
  const type = skjema.marks[navn];
  if (selection.empty) return !!type.isInSet(storedMarks ?? selection.$from.marks());
  let harTekst = false;
  let alle = true;
  doc.nodesBetween(selection.from, selection.to, (node) => {
    if (node.isText) {
      harTekst = true;
      if (!type.isInSet(node.marks)) alle = false;
    }
    return alle;
  });
  return harTekst && alle;
}

export const veksleFlagg = (navn: Tekstflagg): Command =>
  toggleMark(skjema.marks[navn], null, { removeWhenPresent: false });

/** Fargen til hele utvalget: null uten farge, undefined når utvalget har flere. */
export function gjeldendeFarge(
  { selection, storedMarks, doc }: EditorState,
  navn: Fargemerke,
): string | null | undefined {
  const fargen = (merker: readonly Mark[]): string | null =>
    skjema.marks[navn].isInSet(merker)?.attrs.verdi ?? null;
  if (selection.empty) return fargen(storedMarks ?? selection.$from.marks());
  const funnet = new Set<string | null>();
  doc.nodesBetween(selection.from, selection.to, (node) => {
    if (node.isText) funnet.add(fargen(node.marks));
  });
  return funnet.size > 1 ? undefined : ([...funnet][0] ?? null);
}

/** Setter fargen på utvalget, eller på det som skrives videre. null fjerner den. */
export const settFarge =
  (navn: Fargemerke, verdi: string | null): Command =>
  (state, dispatch) => {
    const { selection, tr } = state;
    const type = skjema.marks[navn];
    if (selection instanceof NodeSelection) return false;
    const merke = verdi === null ? null : type.create({ verdi });
    if (selection.empty) {
      dispatch?.(merke ? tr.addStoredMark(merke) : tr.removeStoredMark(type));
      return true;
    }
    if (merke) tr.addMark(selection.from, selection.to, merke);
    else tr.removeMark(selection.from, selection.to, type);
    dispatch?.(tr);
    return true;
  };

/** Fjerner farger, fet og lignende, og gjør overskrifter og kode til brødtekst. Lister beholdes. */
export const fjernFormatering: Command = (state, dispatch) => {
  const { selection, tr } = state;
  const avsnitt = valgteAvsnitt(state);
  if (avsnitt.length === 0) return false;
  medAttributter(tr, avsnitt, ({ liste }) => ({ stil: 'brodtekst', liste }));
  if (selection.empty) tr.setStoredMarks([]);
  else tr.removeMark(selection.from, selection.to);
  dispatch?.(tr);
  return true;
};

// --- Taster ---

/** Enter i en liste: nytt punkt. I et tomt punkt: ett nivå ut, og til slutt ut av listen. */
export const enterIListe: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!(state.selection instanceof TextSelection)) return false;
  const { stil, liste } = $from.parent.attrs as Avsnittsattributter;
  if (!liste) return false;
  const { tr } = state;
  if ($from.parent.content.size === 0) {
    const ny = liste.niva > 0 ? { ...liste, niva: liste.niva - 1 } : null;
    tr.setNodeMarkup($from.before(), null, { stil, liste: ny } satisfies Avsnittsattributter);
  } else {
    const merker = state.storedMarks ?? ($to.parentOffset > 0 ? $from.marks() : null);
    tr.deleteSelection();
    tr.split(tr.mapping.map($from.pos), 1, [
      { type: skjema.nodes.avsnitt, attrs: { stil, liste } satisfies Avsnittsattributter },
    ]);
    if (merker) tr.ensureMarks(merker);
  }
  dispatch?.(tr.scrollIntoView());
  return true;
};

/** Enter i kode gir ny linje. På en tom linje sist i avsnittet går markøren ut av koden. */
export const enterIKode: Command = (state, dispatch) => {
  const { $from, $to, empty } = state.selection;
  if ($from.parent.attrs.stil !== 'kode' || !$from.sameParent($to)) return false;
  const { tr } = state;
  const tomLinje = $from.nodeBefore?.type === skjema.nodes.linjeskift;
  if (empty && $from.parentOffset === $from.parent.content.size && tomLinje) {
    tr.delete($from.pos - 1, $from.pos);
    const etter = tr.mapping.map($from.after());
    tr.insert(etter, skjema.node('avsnitt'));
    tr.setSelection(TextSelection.create(tr.doc, etter + 1));
  } else {
    tr.replaceSelectionWith(skjema.node('linjeskift'));
  }
  dispatch?.(tr.scrollIntoView());
  return true;
};

/** Backspace først i et listepunkt: ett nivå ut, så vanlig tekst. Et tomt avsnitt mister stilen. */
export const slettBakoverVedStart: Command = (state, dispatch) => {
  const her = vedMarkoren(state);
  if (!her || state.selection.$from.parentOffset > 0) return false;
  const { liste, stil, node, pos } = her;
  let nye: Avsnittsattributter | null = null;
  if (liste) nye = { stil, liste: liste.niva > 0 ? { ...liste, niva: liste.niva - 1 } : null };
  else if (stil !== 'brodtekst' && node.content.size === 0) nye = { stil: 'brodtekst', liste };
  if (!nye) return false;
  dispatch?.(state.tr.setNodeMarkup(pos, null, nye).scrollIntoView());
  return true;
};

/**
 * Tab i en liste endrer nivået, og er brukt opp også når nivået ikke kan endres. I kode gir den en
 * tabulator. Ellers flytter Tab fokus som på andre nettsider.
 */
export const tab =
  (steg: 1 | -1): Command =>
  (state, dispatch) => {
    const avsnitt = valgteAvsnitt(state);
    if (avsnitt.some((a) => a.liste)) {
      flyttNiva(steg)(state, dispatch);
      return true;
    }
    if (avsnitt.length !== 1 || avsnitt[0]?.stil !== 'kode') return false;
    if (steg > 0) dispatch?.(state.tr.insertText('\t').scrollIntoView());
    else {
      const { from, $from } = state.selection;
      if ($from.nodeBefore?.text?.endsWith('\t')) dispatch?.(state.tr.delete(from - 1, from));
    }
    return true;
  };
