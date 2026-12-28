import { chainCommands } from 'prosemirror-commands';
import { undoInputRule } from 'prosemirror-inputrules';
import { angre, gjorOm } from '../redigering/historikk';
import type { Kommando } from './kommando';

export const historikkommandoer = {
  angre: {
    id: 'angre',
    navn: 'Angre',
    ikon: 'angre',
    snarveier: ['Mod-z'],
    // Ble tegnene nettopp gjort om, for eksempel til en liste, angres bare det.
    utfor: chainCommands(undoInputRule, angre),
  },
  gjorOm: {
    id: 'gjor-om',
    navn: 'Gjør om',
    ikon: 'gjor-om',
    snarveier: ['Mod-Shift-z', 'Mod-y'],
    utfor: gjorOm,
  },
} satisfies Record<string, Kommando>;
