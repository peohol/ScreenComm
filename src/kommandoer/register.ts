import type { Command } from 'prosemirror-state';
import { historikkommandoer } from './historikk';
import type { Kommando } from './kommando';
import { tekstkommandoer } from './tekst';

/** Alle handlinger i appen. Nye områder legges i egne filer og tas med her. */
export const kommandoer = { ...historikkommandoer, ...tekstkommandoer };

export const snarveier: Record<string, Command> = Object.fromEntries(
  Object.values<Kommando>(kommandoer).flatMap((k) =>
    (k.snarveier ?? []).map((tast) => [tast, k.utfor]),
  ),
);
