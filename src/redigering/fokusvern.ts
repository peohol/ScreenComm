import { NodeSelection, Plugin } from 'prosemirror-state';

/**
 * Når fokus kommer tilbake til dokumentet, setter nettleseren sin egen markør ved siden av bildet,
 * og redigeringen ville lest den som et nytt utvalg. Et valgt bilde, og markeringen i det, beholdes
 * derfor uansett hvem som gir fokus: en meny, et vindu eller nettleseren selv.
 */
export const fokusvern = new Plugin({
  props: {
    handleDOMEvents: {
      focus(visning) {
        // Etter at nettleseren og ProseMirror er ferdige med å flytte fokus, men før de melder fra
        // om den nye markøren. Et klikk har da rukket å velge noe annet.
        queueMicrotask(() => {
          const erValgt = visning.state.selection instanceof NodeSelection;
          if (!visning.isDestroyed && erValgt && visning.hasFocus()) visning.focus();
        });
        return false;
      },
    },
  },
});
