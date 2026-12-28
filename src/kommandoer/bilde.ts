import { flyttNed, flyttOpp, slettValgt } from '../redigering/flytting';
import { velgOgSettInnBilder } from '../redigering/innsetting';
import { beskjaeringskommandoer } from './beskjaering';
import type { Kommando } from './kommando';
import { sidekommandoer } from './side';
import { storflatekommandoer } from './storflate';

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
  slettBilde: {
    id: 'slett-bilde',
    navn: 'Slett bilde',
    ikon: 'slett',
    fare: true,
    utfor: slettValgt,
  },
} satisfies Record<string, Kommando>;

const { flyttOpp: opp, flyttNed: ned, slettBilde } = bildekommandoer;

/** Det som kan gjøres med hele illustrasjonen, gruppert slik det vises i menyer. */
export const bildehandlinger: readonly (readonly Kommando[])[] = [
  [
    storflatekommandoer.redigerBilde,
    beskjaeringskommandoer.beskjaer,
    beskjaeringskommandoer.nullstillBeskjaering,
  ],
  [opp, ned, sidekommandoer.liggendeArkForBildet],
  [slettBilde],
];
