import { chainCommands } from 'prosemirror-commands';
import type { Command } from 'prosemirror-state';
import { beskjaeringskommandoer } from './beskjaering';
import { bildekommandoer } from './bilde';
import { fargekommandoer } from './farger';
import { historikkommandoer } from './historikk';
import type { Kommando } from './kommando';
import { sidekommandoer } from './side';
import { storflatekommandoer } from './storflate';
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
  ...storflatekommandoer,
};

/**
 * Snarveier med Ctrl eller Cmd er alltid våre, også når handlingen ikke gjelder. Ellers prøver
 * redigeringen samme tast uten Shift, og «Gjør om» uten noe å gjøre om blir til «Angre».
 */
const somSnarvei =
  (tast: string, utfor: Command): Command =>
  (...med) =>
    utfor(...med) || tast.startsWith('Mod-');

/**
 * Flere handlinger kan ha samme tast. Den som er registrert sist, er mest bestemt og prøves først,
 * og de andre får tasten når den ikke gjelder.
 */
const tabell = new Map<string, Command[]>();
for (const { snarveier: taster = [], utfor } of Object.values<Kommando>(kommandoer)) {
  for (const tast of taster) tabell.set(tast, [utfor, ...(tabell.get(tast) ?? [])]);
}

export const snarveier: Record<string, Command> = Object.fromEntries(
  [...tabell].map(([tast, utfor]) => [tast, somSnarvei(tast, chainCommands(...utfor))]),
);
