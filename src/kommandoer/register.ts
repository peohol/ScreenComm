import type { Command } from 'prosemirror-state';
import { bildekommandoer } from './bilde';
import { historikkommandoer } from './historikk';
import type { Kommando } from './kommando';
import { tegnekommandoer } from './tegning';
import { tekstkommandoer } from './tekst';

/** Alle handlinger i appen. Nye områder legges i egne filer og tas med her. */
export const kommandoer = {
  ...historikkommandoer,
  ...tekstkommandoer,
  ...bildekommandoer,
  ...tegnekommandoer,
};

export const snarveier: Record<string, Command> = Object.fromEntries(
  Object.values<Kommando>(kommandoer).flatMap((k) =>
    (k.snarveier ?? []).map((tast) => [tast, k.utfor]),
  ),
);
