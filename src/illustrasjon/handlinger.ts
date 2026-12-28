import { chainCommands } from 'prosemirror-commands';
import { type Command, type EditorState, NodeSelection } from 'prosemirror-state';
import { medNyeIder, nyId } from '../dokument/lag';
import type { Illustrasjon } from '../dokument/skjema';
import { paaBildet } from '../geometri/beskjaering';
import type { Angretrinn } from '../redigering/historikk';
import { finnIllustrasjon } from '../redigering/historikk';
import { avsluttBeskjaering, beskjaerer, flyttMedPil } from './beskjaering/handlinger';
import { leggTil, medObjekt, uten } from './markeringer';
import { finnVerktoy, reglerFor } from './objekter/register';
import type { Markering, Utseende } from './objekter/regler';
import { medNyPeker, medTekst, NY_PEKER } from './objekter/tekstboks';
import { utseendeFor } from './standardvalg';
import {
  aktivIllustrasjon,
  erStor,
  erTom,
  INGEN_VALGT,
  omgivelserFor,
  PANORER,
  settTegning,
  type Tegneendring,
  tegneendring,
  tegningAv,
  type Valgt,
  VELG,
  valgtObjekt,
} from './tilstand';

/** Objektet er satt der det er nå, av brukeren, i bildet slik det er beskåret nå. */
export function plassertHer<M extends Markering>(objekt: M, { beskjaering }: Illustrasjon): M {
  if (objekt.type === 'sladd') return objekt;
  if (objekt.type === 'kommentar') {
    return { ...objekt, punkt: paaBildet(objekt.punkt, beskjaering) };
  }
  return { ...objekt, plassertI: beskjaering };
}

interface Resultat {
  ill?: Illustrasjon;
  tegning?: Tegneendring;
  trinn?: Angretrinn;
}

/** En handling på det valgte objektet. null betyr at den ikke er tilgjengelig. */
export const paaValgt =
  (utfor: (valgt: Valgt, state: EditorState) => Resultat | null): Command =>
  (state, dispatch) => {
    const valgt = valgtObjekt(state);
    const resultat = valgt && utfor(valgt, state);
    if (!resultat) return false;
    const { ill = valgt.illustrasjon, tegning, trinn } = resultat;
    dispatch?.(
      tegneendring(
        state,
        ill.id,
        (naa) => (ill === valgt.illustrasjon ? naa : ill),
        tegning,
        trinn,
      ),
    );
    return true;
  };

const slettValgt = paaValgt(({ illustrasjon: ill, objekt, tegning }) => {
  if (objekt.type === 'tekstboks' && objekt.pekere.some((p) => p.id === tegning.haandtak)) {
    const pekere = objekt.pekere.filter((p) => p.id !== tegning.haandtak);
    return { ill: medObjekt(ill, { ...objekt, pekere }), tegning: { haandtak: null } };
  }
  return { ill: uten(ill, objekt), tegning: INGEN_VALGT };
});

/** Under beskjæringen er det ingen markering valgt, og tasten skal ikke fjerne hele bildet. */
export const slett: Command = chainCommands(beskjaerer, slettValgt);

/** Fjerner den valgte pekeren, eller den eneste. */
export const fjernPeker = paaValgt(({ illustrasjon: ill, objekt, tegning }) => {
  if (objekt.type !== 'tekstboks') return null;
  const [eneste, ...flere] = objekt.pekere;
  const bort =
    objekt.pekere.find((p) => p.id === tegning.haandtak) ?? (flere.length === 0 ? eneste : null);
  if (!bort) return null;
  const pekere = objekt.pekere.filter((p) => p !== bort);
  return { ill: medObjekt(ill, { ...objekt, pekere }), tegning: { haandtak: null } };
});

export const leggTilPeker = paaValgt(({ illustrasjon: ill, objekt, omgivelser }) => {
  if (objekt.type !== 'tekstboks') return null;
  const [boks, peker] = medNyPeker(objekt, omgivelser);
  return { ill: medObjekt(ill, boks), tegning: { haandtak: peker.id } };
});

const DUPLIKATAVSTAND = 12;

export const dupliser = paaValgt(({ illustrasjon: ill, objekt, tegning, omgivelser }) => {
  if (tegning.nytt || objekt.type === 'kommentar') return null;
  const avstand = DUPLIKATAVSTAND * omgivelser.punkt;
  const flyttet = reglerFor(objekt).flytt(objekt, avstand, avstand);
  const kopi = medNyeIder(plassertHer(flyttet, ill));
  if (kopi.type === 'tekstboks') {
    kopi.pekere = kopi.pekere.map((p) => ({
      ...p,
      maal: { x: p.maal.x + avstand, y: p.maal.y + avstand },
    }));
  }
  const objekter = ill.objekter.flatMap((o) => (o === objekt ? [o, kopi] : [o]));
  return { ill: { ...ill, objekter }, tegning: { ...INGEN_VALGT, valgt: kopi.id } };
});

/** Bytter plass med det nærmeste objektet over eller under. Sladder ligger alltid underst. */
const flyttLag = (retning: 1 | -1) =>
  paaValgt(({ illustrasjon: ill, objekt }) => {
    if (objekt.type === 'kommentar') return null;
    const objekter = [...ill.objekter];
    const fra = objekter.indexOf(objekt);
    let til = fra + retning;
    while (objekter[til]?.type === 'sladd') til += retning;
    const andre = objekter[til];
    if (!andre || objekt.type === 'sladd') return null;
    objekter[til] = objekt;
    objekter[fra] = andre;
    return { ill: { ...ill, objekter } };
  });
export const flyttForover = flyttLag(1);
export const flyttBakover = flyttLag(-1);

/** Flytter objektet, håndtaket som har fokus, eller beskjæringen, i kildepiksler. */
export const flytt = (dx: number, dy: number): Command =>
  chainCommands(flyttMedPil(dx, dy), flyttValgt(dx, dy));

const flyttValgt = (dx: number, dy: number) =>
  paaValgt(({ illustrasjon: ill, objekt, tegning, omgivelser }) => {
    const regler = reglerFor(objekt);
    const haandtak = regler.haandtak(objekt, omgivelser).find((h) => h.id === tegning.haandtak);
    const ny = haandtak
      ? regler.dra(
          objekt,
          haandtak.id,
          { x: haandtak.punkt.x + dx, y: haandtak.punkt.y + dy },
          false,
          omgivelser,
        )
      : regler.flytt(objekt, dx, dy);
    return {
      ill: medObjekt(ill, plassertHer(ny, ill)),
      trinn: { samle: `flytt:${objekt.id}:${tegning.haandtak ?? ''}` },
    };
  });

/** Verktøyet utseendet gjelder: det valgte objektets, ellers det aktive. */
export function gjeldendeVerktoy(valgt: Valgt | null, verktoy: string) {
  return finnVerktoy(valgt ? reglerFor(valgt.objekt).verktoy(valgt.objekt) : verktoy);
}

/** Endrer det valgte objektet, og husker valget til neste gang verktøyet brukes. */
export const settUtseende =
  (endring: Partial<Utseende>): Command =>
  (state, dispatch) => {
    const aktiv = aktivIllustrasjon(state);
    if (!aktiv) return false;
    const tegning = tegningAv(state);
    const valgt = valgtObjekt(state);
    const objekt =
      valgt && reglerFor(valgt.objekt).medUtseende(valgt.objekt, endring, valgt.omgivelser);

    let verktoy = gjeldendeVerktoy(valgt && objekt && { ...valgt, objekt }, tegning.verktoy);
    if (!verktoy) return false;
    if (!objekt) {
      const neste = verktoy.medValg?.({ ...utseendeFor(tegning.valg, verktoy.id), ...endring });
      verktoy = finnVerktoy(neste ?? '') ?? verktoy;
    }
    const { id } = verktoy;
    const husket = { ...tegning.valg.utseende[id], ...endring };
    dispatch?.(
      tegneendring(state, aktiv.id, (ill) => (objekt ? medObjekt(ill, objekt) : ill), {
        valg: { ...tegning.valg, utseende: { ...tegning.valg.utseende, [id]: husket } },
        ...(!objekt && { verktoy: id }),
      }),
    );
    return true;
  };

export const velgVerktoy =
  (verktoy: string): Command =>
  (state, dispatch) => {
    if (!aktivIllustrasjon(state)) return false;
    dispatch?.(settTegning(state.tr, { ...INGEN_VALGT, verktoy }));
    return true;
  };

/** Hånden i den store flaten. Beskjæringen fortsetter, og der slår samme knapp hånden av igjen. */
export const velgHaand: Command = (state, dispatch) => {
  if (!erStor(state)) return false;
  if (!beskjaerer(state)) return velgVerktoy(PANORER)(state, dispatch);
  const verktoy = tegningAv(state).verktoy === PANORER ? VELG : PANORER;
  dispatch?.(settTegning(state.tr, { verktoy }));
  return true;
};

/** Gjør illustrasjonen aktiv om den ikke er det, og bytter hva som er valgt i den. */
const velgI =
  (illustrasjonId: string, valg: Tegneendring): Command =>
  (state, dispatch) => {
    const funnet = finnIllustrasjon(state, illustrasjonId);
    if (!funnet) return false;
    const { tr } = state;
    if (aktivIllustrasjon(state)?.id !== illustrasjonId) {
      tr.setSelection(NodeSelection.create(tr.doc, funnet.pos));
    }
    dispatch?.(settTegning(tr, { ...INGEN_VALGT, ...valg }));
    return true;
  };

export const velgObjekt = (
  illustrasjonId: string,
  objektId: string | null,
  haandtak: string | null = null,
): Command => velgI(illustrasjonId, { valgt: objektId, haandtak });

export const skrivIObjekt = (illustrasjonId: string, objektId: string): Command =>
  velgI(illustrasjonId, { valgt: objektId, skriver: true });

/** Åpner den aktive illustrasjonen i den store flaten. En ny boks uten tekst blir ikke med. */
export const apneStor: Command = (state, dispatch) => {
  if (!aktivIllustrasjon(state) || erStor(state)) return false;
  dispatch?.(settTegning(state.tr, { stor: true, ...(tegningAv(state).nytt && INGEN_VALGT) }));
  return true;
};

export const lukkStor: Command = (state, dispatch) => {
  if (!erStor(state)) return false;
  dispatch?.(settTegning(state.tr, { stor: false }));
  return true;
};

/** Ett steg tilbake: fra skriving til boksen, fra objektet til ingen valgt, fra verktøyet til velg
 * og fra den store flaten til dokumentet. */
export const avbryt: Command = (state, dispatch, visning) => {
  if (!aktivIllustrasjon(state)) return false;
  if (beskjaerer(state)) return avsluttBeskjaering(state, dispatch, visning);
  const { valgt, skriver, verktoy } = tegningAv(state);
  if (skriver) return velgFerdigBoks(state, dispatch);
  if (valgt) dispatch?.(settTegning(state.tr, INGEN_VALGT));
  else if (verktoy !== VELG) dispatch?.(settTegning(state.tr, { verktoy: VELG }));
  else return lukkStor(state, dispatch);
  return true;
};

/** Det som har tekst, er klart til å skrives i med en gang det er satt. */
const harTekst = ({ type }: Markering) => type === 'tekstboks' || type === 'kommentar';

export const redigerTekst = paaValgt(({ objekt }) =>
  harTekst(objekt) ? { tegning: { skriver: true, haandtak: null } } : null,
);

export const skrivTekst = (tekst: string) =>
  paaValgt(({ illustrasjon: ill, objekt, tegning, omgivelser }) => {
    if (objekt.type !== 'tekstboks' && objekt.type !== 'kommentar') return null;
    const ny =
      objekt.type === 'kommentar'
        ? { ...objekt, tekst }
        : medTekst(objekt, tekst, tegning.autobredde, omgivelser);
    return { ill: medObjekt(ill, ny), trinn: { samle: `tekst:${objekt.id}` } };
  });

/** En boks som blir stående uten tekst, fjernes. */
const avslutt = (tegning: (boks: Markering) => Tegneendring) =>
  paaValgt(({ illustrasjon: ill, objekt, tegning: { skriver, nytt } }) => {
    if (!skriver) return null;
    return {
      ...(erTom(objekt) &&
        !nytt && {
          ill: uten(ill, objekt),
          trinn: { samle: `tekst:${objekt.id}` },
        }),
      tegning: tegning(objekt),
    };
  });
export const avsluttSkriving = avslutt(() => INGEN_VALGT);
/** Boksen er fortsatt valgt, så Slett rett etterpå gjelder den og ikke hele bildet. */
const velgFerdigBoks = avslutt(({ id }) => ({ ...INGEN_VALGT, valgt: id }));

/**
 * Setter et nytt objekt inn, øverst. En kommentar er i dokumentet med en gang, så flere markører
 * kan settes etter hverandre og forklares etterpå.
 */
export const settInn = (illustrasjonId: string, objekt: Markering, autobredde = false): Command => {
  const tegning = { ...INGEN_VALGT, valgt: objekt.id, skriver: harTekst(objekt) };
  return (state, dispatch) => {
    dispatch?.(
      objekt.type === 'tekstboks'
        ? settTegning(state.tr, { ...tegning, nytt: objekt, autobredde })
        : tegneendring(state, illustrasjonId, (ill) => leggTil(ill, objekt), tegning),
    );
    return true;
  };
};

/** Enter på det som har fokus: skriv i boksen, lag pekeren, eller avslutt beskjæringen. */
export const aktiver: Command = (state, dispatch, visning) =>
  chainCommands(
    avsluttBeskjaering,
    tegningAv(state).haandtak === NY_PEKER ? leggTilPeker : redigerTekst,
  )(state, dispatch, visning);

/** Setter et ferdig objekt midt i bildet, for den som ikke tegner med peker. */
export const brukVerktoy =
  (id: string): Command =>
  (state, dispatch) => {
    const { laast, valg } = tegningAv(state);
    const ill = aktivIllustrasjon(state);
    const verktoy = finnVerktoy(id);
    if (!ill || !verktoy) return false;
    const omgivelser = omgivelserFor(state, ill.id);
    const { x, y, bredde, hoyde } = ill.beskjaering;
    const c = { x: x + bredde / 2, y: y + hoyde / 2 };
    const [dx, dy] = [50 * omgivelser.punkt, 30 * omgivelser.punkt];
    const objekt = verktoy.lag(
      verktoy.klikk
        ? [c]
        : [
            { x: c.x - dx, y: c.y + dy },
            { x: c.x + dx, y: c.y - dy },
          ],
      { ...omgivelser, id: nyId(), illustrasjon: ill, utseende: utseendeFor(valg, id), laast },
    );
    return !!objekt && settInn(ill.id, objekt, true)(state, dispatch);
  };

const veksle =
  (bryter: 'laast' | 'lupe'): Command =>
  (state, dispatch) => {
    if (!aktivIllustrasjon(state)) return false;
    dispatch?.(settTegning(state.tr, { [bryter]: !tegningAv(state)[bryter] }));
    return true;
  };
export const vekslLaas = veksle('laast');
export const vekslLupe = veksle('lupe');
