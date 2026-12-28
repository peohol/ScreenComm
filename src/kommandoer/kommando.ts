import { closeHistory } from 'prosemirror-history';
import type { Command, EditorState } from 'prosemirror-state';

/**
 * En handling brukeren kan utføre. Verktøylinje, menyer, verktøytips og tastatur leser alle fra
 * samme oppføring, så navn, ikon og virkning er like overalt.
 */
export interface Kommando {
  /** Norsk uten særtegn, med bindestrek. */
  id: string;
  /** Kort verb eller navn, slik det står i menyer og verktøytips. */
  navn: string;
  /** Filnavn uten .svg i src/design/ikoner/svg. */
  ikon: string;
  /** I ProseMirrors form, for eksempel 'Mod-Shift-z'. Den første vises i verktøytips. */
  snarveier?: readonly string[];
  /** En snarvei nettleseren eier, som Ctrl+C. Den vises, men registreres ikke. */
  visSnarvei?: string;
  /** Det brukeren kan skrive i teksten for å få det samme, for eksempel '# '. Vises i menyer. */
  skriv?: string;
  /** Sletter noe. Vises i advarselsfarge. */
  fare?: true;
  /** Utfører handlingen. Kalles uten `dispatch` for å finne ut om den er tilgjengelig. */
  utfor: Command;
  /** Om handlingen er slått på der markøren står, for eksempel fet. */
  erPaa?: (state: EditorState) => boolean;
}

/** Snarveien som vises i menyer og verktøytips. */
export const synligSnarvei = (k: Kommando): string | undefined => k.snarveier?.[0] ?? k.visSnarvei;

/** Gjør en kommando til et eget angretrinn, atskilt fra skrivingen rett før og etter. */
export const egetTrinn =
  (utfor: Command): Command =>
  (state, dispatch, visning) =>
    utfor(
      state,
      dispatch &&
        ((tr) => {
          dispatch(tr.docChanged ? closeHistory(tr) : tr);
          if (tr.docChanged && visning) dispatch(closeHistory(visning.state.tr));
        }),
      visning,
    );

/** En handling i appen som ikke endrer dokumentet. Er alltid tilgjengelig når ikke annet er sagt. */
export const handling =
  (gjor: () => void, tilgjengelig: () => boolean = () => true): Command =>
  (_state, dispatch) => {
    if (!tilgjengelig()) return false;
    if (dispatch) gjor();
    return true;
  };
