import { nyId } from '../dokument/lag';
import type { Illustrasjon, Punkt } from '../dokument/skjema';
import { laasRetning, pluss } from '../geometri/laas';
import type { Redaktor } from '../redigering/redaktor';
import { leggTilPeker, plassertHer, redigerTekst, settInn, velgObjekt } from './handlinger';
import { finnMarkering, leggTil, medObjekt } from './markeringer';
import { reglerFor } from './objekter/register';
import type { Haandtak, Markering, Verktoy } from './objekter/regler';
import { NY_PEKER } from './objekter/tekstboks';
import { utseendeFor } from './standardvalg';
import { omgivelserFor, tegneendring, tegningAv } from './tilstand';

/**
 * Et drag. Så lenge det pågår, er resultatet bare visningstilstand. Dokumentet endres én gang, i
 * `ferdig`. Avbrytes draget, er det derfor ingenting å rydde opp.
 */
export interface Gest {
  /** Bildet slik det blir om draget slutter her, eller null når det ikke gir noe. */
  vis: (punkter: readonly [Punkt, ...Punkt[]], laast: boolean) => Illustrasjon | null;
  ferdig: (vist: Illustrasjon) => void;
  /** Pekeren ble sluppet uten at den hadde flyttet seg. */
  klikk: () => void;
}

const siste = (punkter: readonly [Punkt, ...Punkt[]]) => punkter.at(-1) ?? punkter[0];

export function tegn(
  redaktor: Redaktor,
  ill: Illustrasjon,
  verktoy: Verktoy,
  start: Punkt,
  truffet: Markering | null,
): Gest {
  const omgivelser = omgivelserFor(redaktor.tilstand, ill.id);
  const grunnlag = {
    ...omgivelser,
    id: nyId(),
    illustrasjon: ill,
    utseende: utseendeFor(tegningAv(redaktor.tilstand).valg, verktoy.id),
  };
  const sett = (objekt: Markering | null | undefined, autobredde: boolean) =>
    redaktor.utfor(
      objekt ? settInn(ill.id, objekt, autobredde) : velgObjekt(ill.id, truffet?.id ?? null),
    );
  return {
    vis: (punkter, laast) => {
      const objekt = verktoy.lag(punkter, { ...grunnlag, laast });
      return objekt && leggTil(ill, objekt);
    },
    ferdig: (vist) => {
      const objekt = finnMarkering(vist, grunnlag.id);
      sett(objekt, objekt?.type === 'tekstboks' && objekt.pekere.length > 0);
    },
    klikk: () =>
      sett(
        truffet || !verktoy.klikk ? null : verktoy.lag([start], { ...grunnlag, laast: false }),
        true,
      ),
  };
}

const lagre = (
  redaktor: Redaktor,
  ill: Illustrasjon,
  objekt: Markering,
  haandtak?: string | null,
) =>
  redaktor.utfor((state, dispatch) => {
    dispatch?.(
      tegneendring(
        state,
        ill.id,
        (naa) => medObjekt(naa, objekt),
        haandtak === undefined ? {} : { haandtak },
      ),
    );
    return true;
  });

/**
 * @param varValgt om objektet hadde fokus før trykket. Et nytt trykk åpner da teksten. På en
 * nummermarkør gjør det første trykket det, for den viser ikke teksten selv.
 */
export function flyttObjekt(
  redaktor: Redaktor,
  ill: Illustrasjon,
  objekt: Markering,
  start: Punkt,
  varValgt: boolean,
): Gest {
  return {
    vis: (punkter, laast) => {
      const til = laast ? laasRetning(start, siste(punkter)) : siste(punkter);
      const ny = reglerFor(objekt).flytt(objekt, til.x - start.x, til.y - start.y);
      return medObjekt(ill, plassertHer(ny, ill));
    },
    ferdig: (vist) => {
      const ny = finnMarkering(vist, objekt.id);
      if (ny) lagre(redaktor, ill, ny);
    },
    klikk: () => {
      if (varValgt || objekt.type === 'kommentar') redaktor.utfor(redigerTekst);
    },
  };
}

export function draHaandtak(
  redaktor: Redaktor,
  ill: Illustrasjon,
  objekt: Markering,
  haandtak: Haandtak,
  start: Punkt,
): Gest {
  const omgivelser = omgivelserFor(redaktor.tilstand, ill.id);
  // Pekeren treffer sjelden midt på håndtaket. Avstanden beholdes, så ingenting hopper.
  const [dx, dy] = [haandtak.punkt.x - start.x, haandtak.punkt.y - start.y];
  const { skriver } = tegningAv(redaktor.tilstand);
  const velg = (id: string | null) =>
    redaktor.utfor((state, dispatch) => {
      dispatch?.(tegneendring(state, ill.id, (naa) => naa, { haandtak: id }));
      return true;
    });
  return {
    vis: (punkter, laast) => {
      const til = pluss(
        siste(punkter),
        haandtak.id === NY_PEKER ? 0 : dx,
        haandtak.id === NY_PEKER ? 0 : dy,
      );
      const ny = reglerFor(objekt).dra(objekt, haandtak.id, til, laast, omgivelser);
      return medObjekt(ill, plassertHer(ny, ill));
    },
    ferdig: (vist) => {
      const ny = finnMarkering(vist, objekt.id);
      if (!ny) return;
      // Pekerspissen beholder fokus, så den kan finjusteres med piltastene eller fjernes.
      const spiss =
        haandtak.id === NY_PEKER && ny.type === 'tekstboks' ? ny.pekere.at(-1)?.id : haandtak.id;
      const beholder =
        !skriver &&
        reglerFor(ny)
          .haandtak(ny, omgivelser)
          .find((h) => h.id === spiss)?.art === 'maal';
      lagre(redaktor, ill, ny, beholder && spiss ? spiss : null);
    },
    klikk: () => {
      if (haandtak.id === NY_PEKER) redaktor.utfor(leggTilPeker);
      else if (!skriver) velg(haandtak.id);
    },
  };
}
