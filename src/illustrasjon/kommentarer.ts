import type { Command, EditorState } from 'prosemirror-state';
import type { Illustrasjon, Kommentar } from '../dokument/skjema';
import { avledetAv } from '../redigering/avledet';
import { finnIllustrasjon } from '../redigering/historikk';
import { paaValgt, skrivIObjekt } from './handlinger';
import { uten } from './markeringer';
import { aktivIllustrasjon, INGEN_VALGT, tegneendring, tegningAv } from './tilstand';

/** Kommentarene i listen under bildet. De som er skåret bort, står ikke der. */
const listen = (state: EditorState, illustrasjonId: string): readonly Kommentar[] =>
  avledetAv(state).synlighet.get(illustrasjonId)?.synlig.kommentarer ?? [];

/** Legger en kommentar rett foran en annen, eller sist når `foran` er null. */
function omrokkert(ill: Illustrasjon, id: string, foran: string | null): Illustrasjon {
  const flyttes = ill.kommentarer.find((k) => k.id === id);
  if (!flyttes || foran === id) return ill;
  const andre = ill.kommentarer.filter((k) => k !== flyttes);
  const sted = foran === null ? andre.length : andre.findIndex((k) => k.id === foran);
  return sted < 0 ? ill : { ...ill, kommentarer: andre.toSpliced(sted, 0, flyttes) };
}

/** Ett steg opp eller ned i listen for kommentaren som er valgt. */
export const flyttKommentar = (steg: -1 | 1): Command =>
  paaValgt(({ illustrasjon: ill, objekt }, state) => {
    if (objekt.type !== 'kommentar') return null;
    const liste = listen(state, ill.id);
    const fra = liste.findIndex((k) => k.id === objekt.id);
    if (!liste[fra + steg]) return null;
    return { ill: omrokkert(ill, objekt.id, liste[steg < 0 ? fra - 1 : fra + 2]?.id ?? null) };
  });

/** Flytter en kommentar dit den er dratt, og velger den. */
export const plasserKommentar =
  (illustrasjonId: string, id: string, foran: string | null): Command =>
  (state, dispatch) => {
    const ill = finnIllustrasjon(state, illustrasjonId)?.illustrasjon;
    if (!ill?.kommentarer.some((k) => k.id === id)) return false;
    const skrives = tegningAv(state).valgt === id;
    dispatch?.(
      tegneendring(
        state,
        illustrasjonId,
        (naa) => omrokkert(naa, id, foran),
        skrives ? {} : { ...INGEN_VALGT, valgt: id },
      ),
    );
    return true;
  };

/** Skriv videre i kommentaren over eller under den som er valgt. */
export const skrivINabo =
  (steg: -1 | 1): Command =>
  (state, dispatch) => {
    const ill = aktivIllustrasjon(state);
    if (!ill) return false;
    const liste = listen(state, ill.id);
    const fra = liste.findIndex((k) => k.id === tegningAv(state).valgt);
    const nabo = fra < 0 ? undefined : liste[fra + steg];
    return !!nabo && skrivIObjekt(ill.id, nabo.id)(state, dispatch);
  };

/** Sletter markøren og teksten samlet, og fortsetter i kommentaren over. */
export const slettOgGaaTilbake: Command = paaValgt(({ illustrasjon: ill, objekt }, state) => {
  if (objekt.type !== 'kommentar') return null;
  const liste = listen(state, ill.id);
  const over = liste[liste.findIndex((k) => k.id === objekt.id) - 1];
  return {
    ill: uten(ill, objekt),
    tegning: { ...INGEN_VALGT, ...(over && { valgt: over.id, skriver: true }) },
  };
});
