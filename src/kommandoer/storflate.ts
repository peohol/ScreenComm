import type { Command } from 'prosemirror-state';
import { apneStor, lukkStor, velgHaand } from '../illustrasjon/handlinger';
import { erStor, PANORER, tegningAv } from '../illustrasjon/tilstand';
import { utsyn } from '../illustrasjon/utsyn';
import { beskjaeringskommandoer } from './beskjaering';
import type { Kommando } from './kommando';
import type { Kontekstkilde } from './kontekst';
import { visningskommandoer } from './visning';

/** Gjelder bare mens den store flaten er åpen. Ellers går tasten videre til teksten. */
const iStor =
  (gjor: () => void, tilgjengelig: () => boolean = () => true): Command =>
  (state, dispatch) => {
    if (!erStor(state) || !tilgjengelig()) return false;
    if (dispatch) gjor();
    return true;
  };

const zoom = (retning: 1 | -1) =>
  iStor(
    () => {
      const trinn = utsyn.trinn(retning);
      if (trinn) utsyn.zoom(trinn);
    },
    () => utsyn.trinn(retning) !== undefined,
  );

/** Flytter det brukeren ser, når ingen markering er valgt. */
export const panorer = (dx: number, dy: number): Command => iStor(() => utsyn.panorer(-dx, -dy));

const { zoomInn, zoomUt, tilpass, enTilEn } = visningskommandoer;

/** Samme navn og ikoner som for arket, men de gjelder bildet i den store flaten. */
export const storflatekommandoer = {
  redigerBilde: {
    id: 'rediger-bilde',
    navn: 'Rediger bilde',
    ikon: 'rediger-bilde',
    utfor: apneStor,
  },
  tilbake: {
    id: 'tilbake',
    navn: 'Tilbake til dokumentet',
    ikon: 'tilbake',
    // Escape går hit når ikke noe annet skal avbrytes først.
    visSnarvei: 'Escape',
    utfor: lukkStor,
  },
  panorer: {
    id: PANORER,
    navn: 'Flytt utsnittet',
    ikon: 'panorer',
    skriv: 'Mellomrom',
    utfor: velgHaand,
    erPaa: (state) => erStor(state) && tegningAv(state).verktoy === PANORER,
  },
  zoomInnBilde: { ...zoomInn, id: 'zoom-inn-bilde', snarveier: ['+'], utfor: zoom(1) },
  zoomUtBilde: { ...zoomUt, id: 'zoom-ut-bilde', snarveier: ['-'], utfor: zoom(-1) },
  tilpassBilde: {
    ...tilpass,
    id: 'tilpass-bilde',
    snarveier: ['0'],
    utfor: iStor(() => utsyn.tilpass()),
    erPaa: () => utsyn.erTilpasset(),
  },
  enTilEnBilde: {
    ...enTilEn,
    id: 'en-til-en-bilde',
    snarveier: ['1'],
    utfor: iStor(() => utsyn.zoom(1)),
    erPaa: () => utsyn.hent().skala === 1,
  },
} satisfies Record<string, Kommando>;

/** Utenfor markeringene i den store flaten. Å flytte eller slette bildet hører til i dokumentet. */
export const storflatekilde: Kontekstkilde = (mal, redaktor) => {
  if (!erStor(redaktor.tilstand) || !(mal.matches('figure') || mal.closest('.storflate'))) {
    return null;
  }
  const { tilpassBilde, enTilEnBilde, zoomInnBilde, zoomUtBilde, tilbake } = storflatekommandoer;
  return [
    [beskjaeringskommandoer.beskjaer],
    [tilpassBilde, enTilEnBilde],
    [zoomInnBilde, zoomUtBilde],
    [tilbake],
  ];
};
