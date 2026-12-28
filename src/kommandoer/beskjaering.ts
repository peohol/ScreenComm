import {
  avsluttBeskjaering,
  beskjaerer,
  nullstillBeskjaering,
  vekslBeskjaering,
} from '../illustrasjon/beskjaering/handlinger';
import type { Kommando } from './kommando';

export const beskjaeringskommandoer = {
  beskjaer: {
    id: 'beskjaer',
    navn: 'Beskjær',
    ikon: 'beskjaer',
    utfor: vekslBeskjaering,
    erPaa: beskjaerer,
  },
  nullstillBeskjaering: {
    id: 'nullstill-beskjaering',
    navn: 'Vis hele bildet igjen',
    ikon: 'nullstill-beskjaering',
    utfor: nullstillBeskjaering,
  },
  ferdigBeskaaret: {
    id: 'ferdig-beskaaret',
    navn: 'Ferdig',
    ikon: 'hake',
    // Enter og Esc går gjennom de felles handlingene i tegning.ts.
    visSnarvei: 'Enter',
    utfor: avsluttBeskjaering,
  },
} satisfies Record<string, Kommando>;
