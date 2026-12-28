import { flyttNed, flyttOpp } from '../redigering/flytting';
import { velgOgSettInnBilder } from '../redigering/innsetting';
import type { Kommando } from './kommando';

export const bildekommandoer = {
  settInnBilde: {
    id: 'sett-inn-bilde',
    navn: 'Sett inn bilde',
    ikon: 'sett-inn-bilde',
    utfor: velgOgSettInnBilder,
  },
  flyttOpp: {
    id: 'flytt-opp',
    navn: 'Flytt opp',
    ikon: 'flytt-opp',
    snarveier: ['Alt-ArrowUp'],
    utfor: flyttOpp,
  },
  flyttNed: {
    id: 'flytt-ned',
    navn: 'Flytt ned',
    ikon: 'flytt-ned',
    snarveier: ['Alt-ArrowDown'],
    utfor: flyttNed,
  },
} satisfies Record<string, Kommando>;
