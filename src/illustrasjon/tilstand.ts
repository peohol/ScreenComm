import {
  type EditorState,
  NodeSelection,
  Plugin,
  PluginKey,
  type Transaction,
} from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { Illustrasjon, Objekt } from '../dokument/skjema';
import { type Sladd, sladderPerBilde } from '../geometri/synlighet';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { avledetAv } from '../redigering/avledet';
import { type Angretrinn, byttIllustrasjoner, finnIllustrasjon } from '../redigering/historikk';
import { tilInnhold } from '../redigering/omforming';
import { erIllustrasjon, illustrasjonI } from '../redigering/skjema';
import { finnMarkering } from './markeringer';
import { finnVerktoy, VERKTOY } from './objekter/register';
import type { Markering, Omgivelser } from './objekter/regler';
import { lagreTegnevalg, lesTegnevalg, type Tegnevalg } from './standardvalg';

export const VELG = 'velg';
/** Hånden, som flytter utsynet i stor flate. Finnes bare der. */
export const PANORER = 'panorer';

/** Visningstilstand for tegningen. Hører ikke hjemme i dokumentet eller angrehistorikken. */
export interface Tegnetilstand {
  /** `velg`, `panorer`, eller id-en til et verktøy i `VERKTOY`. */
  verktoy: string;
  /** Objektet eller kommentaren i den valgte illustrasjonen som har fokus. */
  valgt: string | null;
  /** Håndtaket piltastene flytter, i stedet for hele objektet. */
  haandtak: string | null;
  /** Om brukeren skriver i det valgte objektet. En kommentar skrives i listen under bildet. */
  skriver: boolean;
  /** En ny tekstboks. Den kommer med i dokumentet når den får tekst. */
  nytt: Objekt | null;
  /** Bredden på boksen følger teksten, til brukeren er ferdig med å skrive den første gangen. */
  autobredde: boolean;
  /** Om brukeren beskjærer bildet. `haandtak` er da kanten piltastene flytter. */
  beskjaerer: boolean;
  /** Bryteren som låser retning og proporsjoner, for den som ikke har Shift. */
  laast: boolean;
  /** Bryteren som holder lupen fremme, for den som ikke har Alt. */
  lupe: boolean;
  /** Om den valgte illustrasjonen er åpen i den store redigeringsflaten. */
  stor: boolean;
  valg: Tegnevalg;
  maaler: Tekstmaaler;
}
export type Tegneendring = Partial<Omit<Tegnetilstand, 'maaler'>>;

export const INGEN_VALGT = {
  valgt: null,
  haandtak: null,
  skriver: false,
  nytt: null,
  autobredde: false,
  beskjaerer: false,
} satisfies Tegneendring;

const nokkel = new PluginKey<Tegnetilstand>('tegning');

export const tegnetilstand = (maaler: Tekstmaaler) =>
  new Plugin<Tegnetilstand>({
    key: nokkel,
    state: {
      init: () => {
        const valg = lesTegnevalg({ sisteVerktoy: VERKTOY[0].id, utseende: {} });
        return {
          ...INGEN_VALGT,
          verktoy: valg.sisteVerktoy,
          laast: false,
          lupe: false,
          stor: false,
          valg,
          maaler,
        };
      },
      apply(tr, forrige, gammel, ny) {
        const endring: Tegneendring | undefined = tr.getMeta(nokkel);
        const [for_, naa] = [aktivIllustrasjon(gammel), aktivIllustrasjon(ny)];
        const byttet = for_?.id !== naa?.id;
        if (!endring && !byttet && for_ === naa) return forrige;

        // Forlater brukeren bildet, lukkes også den store flaten.
        const forlatt = byttet && { ...INGEN_VALGT, stor: false };
        const neste = { ...forrige, ...forlatt, ...endring };
        // Et nytt skjermbilde er klart til å pekes på med en gang.
        if (byttet && naa && tr.docChanged && !finnIllustrasjon(gammel, naa.id)) {
          neste.verktoy = neste.valg.sisteVerktoy;
        }
        // Beskjæringen begynner med å dra i kantene, ikke med å flytte utsynet.
        const begynner = neste.beskjaerer && !forrige.beskjaerer;
        if (neste.verktoy === PANORER && (!neste.stor || begynner)) neste.verktoy = VELG;
        const tegner = neste.verktoy !== VELG && neste.verktoy !== PANORER;
        const huskes = tegner && !finnVerktoy(neste.verktoy)?.engangs;
        if (huskes && neste.verktoy !== neste.valg.sisteVerktoy) {
          neste.valg = { ...neste.valg, sisteVerktoy: neste.verktoy };
        }
        // Objektet kan være borte etter angring.
        const { valgt, nytt } = neste;
        const finnes =
          valgt === null ||
          valgt === nytt?.id ||
          (naa && finnMarkering(naa, valgt)) ||
          andresSladder(ny, naa).some((s) => s.id === valgt);
        return naa && finnes ? neste : { ...neste, ...INGEN_VALGT };
      },
    },
    props: {
      // Med en markering valgt er det ikke hele bildet brukeren vil kopiere eller klippe ut.
      handleDOMEvents: { copy: stoppMedMarkering, cut: stoppMedMarkering },
    },
    view: () => ({
      update: (view, forrige) => {
        const valg = nokkel.getState(view.state)?.valg;
        if (valg && valg !== nokkel.getState(forrige)?.valg) lagreTegnevalg(valg);
      },
    }),
  });

function stoppMedMarkering({ state }: EditorView, hendelse: Event): boolean {
  if (!valgtObjekt(state) && !tegningAv(state).beskjaerer) return false;
  hendelse.preventDefault();
  return true;
}

export function tegningAv(state: EditorState): Tegnetilstand {
  const tilstand = nokkel.getState(state);
  if (!tilstand) throw new Error('Redigeringen mangler tegnetilstanden');
  return tilstand;
}

/** Illustrasjonen verktøyene gjelder, eller null når brukeren er i teksten. */
export const aktivIllustrasjon = ({ selection }: EditorState): Illustrasjon | null =>
  selection instanceof NodeSelection && erIllustrasjon(selection.node)
    ? illustrasjonI(selection.node)
    : null;

/** Om illustrasjonen med denne id-en er åpen i den store redigeringsflaten. */
export const erStor = (state: EditorState, id = aktivIllustrasjon(state)?.id): boolean =>
  id !== undefined && aktivIllustrasjon(state)?.id === id && tegningAv(state).stor;

export const settTegning = (tr: Transaction, endring: Tegneendring): Transaction =>
  tr.setMeta(nokkel, endring);

export const medNytt = (ill: Illustrasjon, nytt: Objekt | null): Illustrasjon =>
  nytt ? { ...ill, objekter: [...ill.objekter, nytt] } : ill;

/** Sladdene som gjelder bildet, men er lagret på en annen visning av det. */
const andresSladder = ({ doc }: Pick<EditorState, 'doc'>, ill: Illustrasjon | null): Sladd[] =>
  ill
    ? (sladderPerBilde(tilInnhold(doc).blokker).get(ill.bildeId) ?? []).filter(
        (s) => !ill.objekter.includes(s),
      )
    : [];

/**
 * Illustrasjonen med alle sladdene som gjelder bildet, slik at de kan velges og endres overalt
 * der de synes. `tegneendring` sørger for at hver sladd fortsatt er lagret ett sted.
 */
export function medAlleSladder(state: EditorState, ill: Illustrasjon): Illustrasjon {
  const andres = andresSladder(state, ill);
  return andres.length > 0 ? { ...ill, objekter: [...andres, ...ill.objekter] } : ill;
}

const INGEN_FLATE = { bredde: 0, hoyde: 0 };

export function omgivelserFor(state: EditorState, id: string): Omgivelser {
  const punkt = avledetAv(state).ombryting.plass.get(id)?.punkt ?? 1;
  const original = finnIllustrasjon(state, id)?.illustrasjon.kildestorrelse ?? INGEN_FLATE;
  return { punkt, original, maaler: tegningAv(state).maaler };
}

export interface Valgt {
  illustrasjon: Illustrasjon;
  objekt: Markering;
  tegning: Tegnetilstand;
  omgivelser: Omgivelser;
}

/** Objektet som har fokus, også når det er en ny boks uten tekst. */
export function valgtObjekt(state: EditorState): Valgt | null {
  const aktiv = aktivIllustrasjon(state);
  if (!aktiv) return null;
  const tegning = tegningAv(state);
  const illustrasjon = medNytt(medAlleSladder(state, aktiv), tegning.nytt);
  const objekt = tegning.valgt && finnMarkering(illustrasjon, tegning.valgt);
  if (!objekt) return null;
  return { illustrasjon, objekt, tegning, omgivelser: omgivelserFor(state, aktiv.id) };
}

const likt = (a: Illustrasjon, b: Illustrasjon): boolean =>
  a.objekter.length === b.objekter.length &&
  a.objekter.every((o, i) => o === b.objekter[i]) &&
  (Object.keys(a) as (keyof Illustrasjon)[]).every((k) => k === 'objekter' || a[k] === b[k]);

/**
 * Den eneste veien fra tegningen til dokumentet. En ny tekstboks holdes utenfor til den har fått
 * tekst, slik at en boks som forlates tom, ikke etterlater noe i dokumentet eller historikken.
 */
export function tegneendring(
  state: EditorState,
  id: string,
  endre: (ill: Illustrasjon) => Illustrasjon,
  tegning: Tegneendring = {},
  trinn: Angretrinn = 'nytt',
): Transaction {
  const ill = finnIllustrasjon(state, id)?.illustrasjon;
  if (!ill) return settTegning(state.tr, tegning);
  const nytt = aktivIllustrasjon(state)?.id === id ? tegningAv(state).nytt : null;
  const andres: readonly Objekt[] = andresSladder(state, ill);
  const foer = medNytt(medAlleSladder(state, ill), nytt);
  const etter = endre(foer);
  const ventende = etter.objekter.find((o) => o.id === nytt?.id && erTom(o)) ?? null;

  // En sladd fra en annen visning blir der den er til den endres. Da flyttes den hit.
  const objekter = etter.objekter.filter((o) => o !== ventende && !andres.includes(o));
  const neste = { ...etter, objekter };
  const endrede = new Set(andres.filter((s) => !etter.objekter.includes(s)));
  const eiere = tilInnhold(state.doc).blokker.flatMap((b) =>
    b.type === 'illustrasjon' && b.objekter.some((o) => endrede.has(o))
      ? [{ ...b, objekter: b.objekter.filter((o) => !endrede.has(o)) }]
      : [],
  );
  const nye = [...(likt(neste, ill) ? [] : [neste]), ...eiere];
  const tr = nye.length > 0 ? byttIllustrasjoner(state, nye, trinn) : state.tr;
  return settTegning(tr, { ...(nytt && { nytt: ventende }), ...tegning });
}

export const erTom = (o: Markering): boolean => o.type === 'tekstboks' && o.tekst.trim() === '';
