import { chainCommands } from 'prosemirror-commands';
import type { EditorState } from 'prosemirror-state';
import {
  aktiver,
  avbryt,
  dupliser,
  fjernPeker,
  flytt,
  flyttBakover,
  flyttForover,
  leggTilPeker,
  redigerTekst,
  slett,
  vekslLaas,
  vekslLupe,
  velgVerktoy,
} from '../illustrasjon/handlinger';
import { VERKTOY } from '../illustrasjon/objekter/register';
import { aktivIllustrasjon, tegningAv, VELG, valgtObjekt } from '../illustrasjon/tilstand';
import type { Kommando } from './kommando';
import type { Kontekstkilde } from './kontekst';
import { panorer } from './storflate';

const erAktivt = (id: string) => (state: EditorState) =>
  aktivIllustrasjon(state) !== null && tegningAv(state).verktoy === id;

const verktoy = ({ id, navn, ikon }: Pick<Kommando, 'id' | 'navn' | 'ikon'>): Kommando => ({
  id,
  navn,
  ikon,
  utfor: velgVerktoy(id),
  erPaa: erAktivt(id),
});

/** Verktøyene, i rekkefølgen de står i linjen. */
export const verktoykommandoer: readonly Kommando[] = [
  verktoy({ id: VELG, navn: 'Velg', ikon: 'velg' }),
  ...VERKTOY.map(verktoy),
];

/** Handlinger på markeringen som er valgt. De gjør ingenting når ingen er det. */
export const objektkommandoer = {
  redigerTekst: {
    id: 'rediger-tekst',
    navn: 'Rediger tekst',
    ikon: 'tekstboks',
    utfor: redigerTekst,
  },
  leggTilPeker: {
    id: 'legg-til-peker',
    navn: 'Legg til peker',
    ikon: 'legg-til-peker',
    utfor: leggTilPeker,
  },
  fjernPeker: {
    id: 'fjern-peker',
    navn: 'Fjern peker',
    ikon: 'fjern-peker',
    utfor: fjernPeker,
  },
  dupliser: {
    id: 'dupliser',
    navn: 'Dupliser',
    ikon: 'dupliser',
    snarveier: ['Mod-d'],
    utfor: dupliser,
  },
  flyttForover: {
    id: 'flytt-forover',
    navn: 'Flytt forover',
    ikon: 'flytt-forover',
    utfor: flyttForover,
  },
  flyttBakover: {
    id: 'flytt-bakover',
    navn: 'Flytt bakover',
    ikon: 'flytt-bakover',
    utfor: flyttBakover,
  },
  slettObjekt: {
    id: 'slett-objekt',
    navn: 'Slett',
    ikon: 'slett',
    // Med tilleggstaster ville tasten ellers gått videre og slettet hele bildet.
    snarveier: ['', 'Shift-', 'Mod-', 'Alt-'].flatMap((m) => [`${m}Delete`, `${m}Backspace`]),
    fare: true,
    utfor: slett,
  },
} satisfies Record<string, Kommando>;

export const laasretning: Kommando = {
  id: 'laas-retning',
  navn: 'Lås retning og proporsjoner',
  ikon: 'laas-forhold',
  skriv: 'Shift',
  utfor: vekslLaas,
  erPaa: (state) => tegningAv(state).laast,
};

/** Den andre bryteren. Holdes Alt nede, vises lupen så lenge. */
export const lupe: Kommando = {
  id: 'lupe',
  navn: 'Lupe',
  ikon: 'lupe',
  skriv: 'Alt',
  utfor: vekslLupe,
  erPaa: (state) => tegningAv(state).lupe,
};

/** Så langt en piltast flytter utsnittet i den store flaten, i skjermpiksler. */
const PANORERSTEG = 40;

const piler = [
  { id: 'venstre', tast: 'ArrowLeft', dx: -1, dy: 0 },
  { id: 'hoyre', tast: 'ArrowRight', dx: 1, dy: 0 },
  { id: 'opp', tast: 'ArrowUp', dx: 0, dy: -1 },
  { id: 'ned', tast: 'ArrowDown', dx: 0, dy: 1 },
].flatMap(({ id, tast, dx, dy }): Kommando[] =>
  [1, 10].map((steg) => ({
    id: `flytt-${id}-${steg}`,
    navn: `Flytt ${steg} ${steg === 1 ? 'piksel' : 'piksler'} ${id === 'hoyre' ? 'mot høyre' : id === 'venstre' ? 'mot venstre' : id}`,
    ikon: 'flytt',
    snarveier: [steg === 1 ? tast : `Shift-${tast}`],
    utfor: chainCommands(
      flytt(dx * steg, dy * steg),
      panorer(dx * steg * PANORERSTEG, dy * steg * PANORERSTEG),
    ),
  })),
);

/** Har bare virkning fra tastaturet, og vises ikke i linjer eller menyer. */
const tastaturkommandoer: readonly Kommando[] = [
  ...piler,
  { id: 'avbryt', navn: 'Avbryt', ikon: 'lukk', snarveier: ['Escape'], utfor: avbryt },
  {
    id: 'aktiver',
    navn: 'Åpne markeringen',
    ikon: 'tekstboks',
    snarveier: ['Enter'],
    utfor: aktiver,
  },
];

/** Alt om tegning, etter id. */
export const tegnekommandoer: Record<string, Kommando> = Object.fromEntries(
  [
    ...verktoykommandoer,
    ...Object.values(objektkommandoer),
    laasretning,
    lupe,
    ...tastaturkommandoer,
  ].map((k) => [k.id, k]),
);

const { redigerTekst: rediger, leggTilPeker: nyPeker, fjernPeker: utenPeker } = objektkommandoer;
const { dupliser: kopi, flyttForover: frem, flyttBakover: bak, slettObjekt } = objektkommandoer;

/** Tegneflaten velger markeringen under pekeren før denne spørres. Menytasten gir hele figuren. */
export const markeringskilde: Kontekstkilde = (mal, redaktor) => {
  const iBildet = mal.matches('figure') || mal.closest('.tegneflate');
  const valgt = iBildet && valgtObjekt(redaktor.tilstand);
  if (!valgt || valgt.tegning.skriver) return null;
  return [
    ...(valgt.objekt.type === 'tekstboks' ? [[rediger, nyPeker, utenPeker]] : []),
    [kopi, frem, bak],
    [slettObjekt],
  ];
};
