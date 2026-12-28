import type { Command } from 'prosemirror-state';
import { beskjaeringskommandoer } from './beskjaering';
import { bildekommandoer } from './bilde';
import { fargekommandoer } from './farger';
import { historikkommandoer } from './historikk';
import type { Kommando } from './kommando';
import { sidekommandoer } from './side';
import { tegnekommandoer } from './tegning';
import { stilkommandoer, tekstkommandoer } from './tekst';
import { utklippskommandoer } from './utklipp';
import { visningskommandoer } from './visning';

/** Alle handlinger i appen. Nye områder legges i egne filer og tas med her. */
export const kommandoer = {
  ...historikkommandoer,
  ...stilkommandoer,
  ...tekstkommandoer,
  ...fargekommandoer,
  ...bildekommandoer,
  ...beskjaeringskommandoer,
  ...sidekommandoer,
  ...utklippskommandoer,
  ...visningskommandoer,
  ...tegnekommandoer,
};

/**
 * Snarveier med Ctrl eller Cmd er alltid våre, også når handlingen ikke gjelder. Ellers prøver
 * redigeringen samme tast uten Shift, og «Gjør om» uten noe å gjøre om blir til «Angre».
 */
const somSnarvei =
  (tast: string, utfor: Command): Command =>
  (...med) =>
    utfor(...med) || tast.startsWith('Mod-');

export const snarveier: Record<string, Command> = Object.fromEntries(
  Object.values<Kommando>(kommandoer).flatMap((k) =>
    (k.snarveier ?? []).map((tast) => [tast, somSnarvei(tast, k.utfor)]),
  ),
);
