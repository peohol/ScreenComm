import type { Command } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { beskjed } from './beskjed';
import type { Kommando } from './kommando';
import { visSnarvei } from './snarvei';

/** Samme vei som Ctrl+C og Ctrl+X: nettleseren sender hendelsen, og redigeringen svarer. */
const medNettleseren =
  (handling: 'copy' | 'cut'): Command =>
  (state, dispatch, visning) => {
    if (state.selection.empty) return false;
    if (dispatch && visning) {
      visning.focus();
      if (!document.execCommand(handling)) {
        beskjed.vis(
          `Nettleseren tillot det ikke. Bruk ${visSnarvei(handling === 'copy' ? 'Mod-c' : 'Mod-x')}.`,
        );
      }
    }
    return true;
  };

/** Henter utklippstavlen og sender den gjennom samme innliming som Ctrl+V. */
async function limInn(visning: EditorView) {
  const data = new DataTransfer();
  const { doc, selection } = visning.state;
  try {
    for (const del of await navigator.clipboard.read()) {
      for (const type of del.types) {
        const blob = await del.getType(type);
        if (type.startsWith('image/')) {
          data.items.add(new File([blob], `bilde.${type.slice(6)}`, { type }));
        } else {
          data.setData(type, await blob.text());
        }
      }
    }
  } catch {
    beskjed.vis(`Nettleseren ga ikke tilgang til utklippstavlen. Bruk ${visSnarvei('Mod-v')}.`);
    return;
  }
  // Tilgangen kan ta tid. Innholdet skal aldri havne et annet sted enn der brukeren ba om det.
  if (visning.state.doc !== doc || !visning.state.selection.eq(selection)) {
    beskjed.vis('Ikke limt inn, fordi markøren eller dokumentet ble endret. Prøv igjen.');
    return;
  }
  visning.focus();
  // Firefox lager hendelsen uten innholdet når det gis på vanlig måte.
  const hendelse = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(hendelse, 'clipboardData', { value: data });
  visning.dom.dispatchEvent(hendelse);
}

// Nettleseren eier snarveiene. De står i menyen, men skal ikke registreres.
export const utklippskommandoer = {
  klippUt: {
    id: 'klipp-ut',
    navn: 'Klipp ut',
    ikon: 'klipp-ut',
    visSnarvei: 'Mod-x',
    utfor: medNettleseren('cut'),
  },
  kopier: {
    id: 'kopier',
    navn: 'Kopier',
    ikon: 'kopier',
    visSnarvei: 'Mod-c',
    utfor: medNettleseren('copy'),
  },
  limInn: {
    id: 'lim-inn',
    navn: 'Lim inn',
    ikon: 'lim-inn',
    visSnarvei: 'Mod-v',
    utfor: (_state, dispatch, visning) => {
      if (!navigator.clipboard?.read) return false;
      if (dispatch && visning) void limInn(visning);
      return true;
    },
  },
} satisfies Record<string, Kommando>;
