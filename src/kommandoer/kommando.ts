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
  /** Det brukeren kan skrive i teksten for å få det samme, for eksempel '# '. Vises i menyer. */
  skriv?: string;
  /** Sletter noe. Vises i advarselsfarge. */
  fare?: true;
  /** Utfører handlingen. Kalles uten `dispatch` for å finne ut om den er tilgjengelig. */
  utfor: Command;
  /** Om handlingen er slått på der markøren står, for eksempel fet. */
  erPaa?: (state: EditorState) => boolean;
}
