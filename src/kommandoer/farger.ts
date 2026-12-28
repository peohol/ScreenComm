import type { Command } from 'prosemirror-state';
import { type Farge, farger, tekstfarge, uthevinger } from '../design/dokumentstil';
import { type Fargemerke, gjeldendeFarge, settFarge } from '../redigering/tekst';
import { egetTrinn, type Kommando } from './kommando';

/** Fargen knappen setter med ett trykk. Den følger det brukeren valgte sist. */
const sist = new Map<Fargemerke, string>();

/** Fargene som kan leses som tekst på hvitt. Vanlig tekstfarge er ingen farge. */
const paaTekst = farger.filter((f) => !f.lys && f.verdi !== tekstfarge);

export const fargevalg: Record<Fargemerke, { uten: string; farger: readonly Farge[] }> = {
  farge: { uten: 'Vanlig', farger: paaTekst },
  utheving: { uten: 'Ingen', farger: uthevinger },
};

export const sisteFarge = (navn: Fargemerke): string =>
  sist.get(navn) ?? fargevalg[navn].farger[0]?.verdi ?? tekstfarge;

/** Et valg i fargemenyen. null fjerner fargen. */
export function velgFarge(navn: Fargemerke, verdi: string | null): Command {
  const utfor = egetTrinn(settFarge(navn, verdi));
  return (state, dispatch, visning) => {
    if (dispatch && verdi) sist.set(navn, verdi);
    return utfor(state, dispatch, visning);
  };
}

const fargekommando = (
  navn: Fargemerke,
  felt: Pick<Kommando, 'id' | 'navn' | 'ikon' | 'snarveier'>,
): Kommando => {
  const erPaa: Kommando['erPaa'] = (state) => gjeldendeFarge(state, navn) === sisteFarge(navn);
  return {
    ...felt,
    erPaa,
    utfor: (state, dispatch, visning) =>
      velgFarge(navn, erPaa?.(state) ? null : sisteFarge(navn))(state, dispatch, visning),
  };
};

export const fargekommandoer = {
  farge: fargekommando('farge', { id: 'tekstfarge', navn: 'Tekstfarge', ikon: 'tekstfarge' }),
  utheving: fargekommando('utheving', {
    id: 'utheving',
    navn: 'Utheving',
    ikon: 'utheving',
    snarveier: ['Mod-Shift-h'],
  }),
} satisfies Record<Fargemerke, Kommando>;
