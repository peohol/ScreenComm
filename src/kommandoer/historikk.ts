import { redo, undo } from 'prosemirror-history';
import type { Kommando } from './kommando';

export const historikkommandoer = {
  angre: { id: 'angre', navn: 'Angre', ikon: 'angre', snarveier: ['Mod-z'], utfor: undo },
  gjorOm: {
    id: 'gjor-om',
    navn: 'Gjør om',
    ikon: 'gjor-om',
    snarveier: ['Mod-Shift-z', 'Mod-y'],
    utfor: redo,
  },
} satisfies Record<string, Kommando>;
