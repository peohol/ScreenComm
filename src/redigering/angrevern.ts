import { Plugin } from 'prosemirror-state';

const VINDU = 'dialog[open], [role="dialog"]:popover-open';

/**
 * Nettleseren sender angring til dokumentet også når fokus er et annet sted, for eksempel i et
 * tomt skrivefelt eller et åpent vindu. Da ser ikke brukeren hva som blir borte.
 */
export const angrevern = new Plugin({
  props: {
    handleDOMEvents: {
      beforeinput(visning, hendelse) {
        const { ownerDocument: side } = visning.dom;
        if (!hendelse.inputType.startsWith('history')) return false;
        if (
          !side.activeElement?.matches('input, textarea, .kommentarfelt') &&
          !side.querySelector(VINDU)
        ) {
          return false;
        }
        hendelse.preventDefault();
        return true;
      },
    },
  },
});
