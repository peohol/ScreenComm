import { Plugin } from 'prosemirror-state';

/**
 * Beholder det som er valgt når dokumentet får fokus tilbake, for eksempel fra en meny.
 *
 * Nettleseren setter da markøren i teksten, og ProseMirror retter det først etter 20 ms. En tast i
 * mellomtiden ville gjeldt teksten, og brukeren ville mistet bildet som var valgt.
 */
export function beholdUtvalg(): Plugin {
  /** Et klikk velger selv hvor markøren skal stå. */
  let klikker = false;
  return new Plugin({
    props: {
      handleDOMEvents: {
        mousedown: () => {
          klikker = true;
          setTimeout(() => (klikker = false));
        },
        focus: (visning, { target }) => {
          if (!klikker && target === visning.dom) visning.focus();
        },
      },
    },
  });
}
