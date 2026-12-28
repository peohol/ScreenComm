import type { Tekststil } from '../dokument/skjema';
import {
  fjernFormatering,
  flyttNiva,
  gjeldendeListe,
  gjeldendeStil,
  harFlagg,
  type Listetype,
  settStil,
  type Tekstflagg,
  veksleFlagg,
  veksleListe,
} from '../redigering/tekst';
import { egetTrinn, type Kommando } from './kommando';

type Utseende = Pick<Kommando, 'navn' | 'ikon' | 'snarveier' | 'skriv'>;

const flagg = (navn: Tekstflagg, felt: Utseende): Kommando => ({
  ...felt,
  id: navn,
  utfor: egetTrinn(veksleFlagg(navn)),
  erPaa: (state) => harFlagg(state, navn),
});

const stil = (id: Tekststil, felt: Utseende): Kommando => ({
  ...felt,
  id: `stil-${id}`,
  utfor: egetTrinn(settStil(id)),
  erPaa: (state) => gjeldendeStil(state) === id,
});

const liste = (type: Listetype, felt: Utseende): Kommando => ({
  ...felt,
  id: `liste-${type}`,
  utfor: egetTrinn(veksleListe(type)),
  erPaa: (state) => gjeldendeListe(state) === type,
});

/** Stilene et avsnitt kan ha, i rekkefølgen de vises. */
export const stilkommandoer = {
  brodtekst: stil('brodtekst', { navn: 'Brødtekst', ikon: 'brodtekst' }),
  overskrift1: stil('overskrift1', { navn: 'Overskrift 1', ikon: 'overskrift-1', skriv: '#' }),
  overskrift2: stil('overskrift2', { navn: 'Overskrift 2', ikon: 'overskrift-2', skriv: '##' }),
  overskrift3: stil('overskrift3', { navn: 'Overskrift 3', ikon: 'overskrift-3', skriv: '###' }),
  kodeavsnitt: stil('kode', { navn: 'Kodeavsnitt', ikon: 'kode', skriv: '```' }),
} satisfies Record<string, Kommando>;

export const tekstkommandoer = {
  fet: flagg('fet', { navn: 'Fet', ikon: 'fet', snarveier: ['Mod-b'] }),
  kursiv: flagg('kursiv', { navn: 'Kursiv', ikon: 'kursiv', snarveier: ['Mod-i'] }),
  gjennomstreket: flagg('gjennomstreket', {
    navn: 'Gjennomstreking',
    ikon: 'gjennomstreking',
    snarveier: ['Mod-Shift-x'],
  }),
  kode: flagg('kode', { navn: 'Kode', ikon: 'kode', snarveier: ['Mod-e'] }),
  punktliste: liste('punkt', {
    navn: 'Punktliste',
    ikon: 'punktliste',
    snarveier: ['Mod-Shift-8'],
    skriv: '-',
  }),
  nummerertListe: liste('nummer', {
    navn: 'Nummerert liste',
    ikon: 'nummerert-liste',
    snarveier: ['Mod-Shift-7'],
    skriv: '1.',
  }),
  nivaUt: { id: 'niva-ut', navn: 'Nivå ut', ikon: 'niva-ut', utfor: egetTrinn(flyttNiva(-1)) },
  nivaInn: { id: 'niva-inn', navn: 'Nivå inn', ikon: 'niva-inn', utfor: egetTrinn(flyttNiva(1)) },
  fjernFormatering: {
    id: 'fjern-formatering',
    navn: 'Fjern formatering',
    ikon: 'fjern-formatering',
    snarveier: ['Mod-\\'],
    utfor: egetTrinn(fjernFormatering),
  },
} satisfies Record<string, Kommando>;
