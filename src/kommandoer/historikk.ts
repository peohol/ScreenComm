import { chainCommands } from 'prosemirror-commands';
import { redo, undo } from 'prosemirror-history';
import { undoInputRule } from 'prosemirror-inputrules';
import type { Kommando } from './kommando';

export const historikkommandoer = {
  angre: {
    id: 'angre',
    navn: 'Angre',
    ikon: 'angre',
    snarveier: ['Mod-z'],
    // Ble tegnene nettopp gjort om, for eksempel til en liste, angres bare det.
    utfor: chainCommands(undoInputRule, undo),
  },
  gjorOm: {
    id: 'gjor-om',
    navn: 'Gjør om',
    ikon: 'gjor-om',
    snarveier: ['Mod-Shift-z', 'Mod-y'],
    utfor: redo,
  },
} satisfies Record<string, Kommando>;
