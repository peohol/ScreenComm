import { Plugin, Selection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { nyttAvsnitt } from './innsetting';
import { naermesteGrense } from './slippsted';

/** Setter markøren der det ble klikket, og lager et avsnitt når det bare er bilder rundt. */
function skrivVed(visning: EditorView, pos: number) {
  const { tr } = visning.state;
  const { nodeBefore, nodeAfter } = tr.doc.resolve(pos);
  if (nodeBefore?.isTextblock && !nodeAfter?.isTextblock) {
    tr.setSelection(Selection.near(tr.doc.resolve(pos - 1), -1));
  } else {
    if (!nodeAfter?.isTextblock) tr.insert(pos, nyttAvsnitt(tr.doc, pos));
    tr.setSelection(Selection.near(tr.doc.resolve(pos + 1)));
  }
  visning.dispatch(tr);
  visning.focus();
}

/** Et klikk på ledig plass under et bilde fortsetter skrivingen der. */
export const klikkUnder = new Plugin({
  props: {
    handleClick(visning, _pos, hendelse) {
      const maal = hendelse.target;
      const ledig = maal instanceof Element && (maal === visning.dom || maal.matches('.arkskille'));
      const grense = ledig && naermesteGrense(visning, hendelse.clientY);
      if (!grense) return false;
      skrivVed(visning, grense.pos);
      return true;
    },
  },
  view(visning) {
    const slutt = new AbortController();
    visning.dom.ownerDocument.addEventListener(
      'mousedown',
      (e) => {
        const maal = e.target;
        // Bare flaten rundt dokumentet, og ikke rullefeltet.
        if (e.button !== 0 || !(maal instanceof HTMLElement) || maal === visning.dom) return;
        if (!maal.contains(visning.dom) || e.offsetX >= maal.clientWidth) return;
        if (e.clientY <= visning.dom.getBoundingClientRect().bottom) return;
        e.preventDefault();
        skrivVed(visning, visning.state.doc.content.size);
      },
      { signal: slutt.signal },
    );
    return { destroy: () => slutt.abort() };
  },
});
