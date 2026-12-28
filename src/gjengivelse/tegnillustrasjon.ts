import { tekststiler } from '../design/dokumentstil';
import { hoyre, snitt } from '../dokument/rekt';
import type { Illustrasjon, Kommentar, Objekt, ObjektAv, Rekt } from '../dokument/skjema';
import { plasser, rektTil } from '../geometri/avbildning';
import { pekerstart, pilform } from '../geometri/former';
import { klippeflate, type Sladd } from '../geometri/synlighet';
import { ellipsebane, frihandsbane, linjebane, rektbane } from './baner';
import { lesbarTekstfarge } from './lesbarhet';
import type { Tegneelement } from './tegneelement';
import { TEKSTBOKSLUFT, tekstboksoppsett } from './tekstboks';
import type { Tekstmaaler } from './tekstmaal';

type Strek = { farge: string; tykkelse: number };

const SLADDFARGE = '#000000';

/**
 * Tegner det `synlighet` har sluppet gjennom, bakerst først og i kildepiksler. Bildet, deretter
 * sladdene, så markeringene i brukerens rekkefølge, og nummermarkørene øverst.
 */
export function tegnIllustrasjon(
  synlig: Illustrasjon,
  numre: ReadonlyMap<string, number>,
  markorradius: number,
  maaler: Tekstmaaler,
): Tegneelement[] {
  const { bildeId, beskjaering, objekter } = synlig;
  const sladder = objekter.filter((o) => o.type === 'sladd');
  return [
    { type: 'bilde', bildeId, kilde: beskjaering, maal: beskjaering, dekkevne: 1 },
    ...sladder.flatMap((s) => {
      const flate = snitt(s.rekt, beskjaering);
      return flate ? [fylt(flate, SLADDFARGE)] : [];
    }),
    ...objekter.flatMap((objekt): Tegneelement[] => {
      const elementer = tegnObjekt(objekt, bildeId, sladder, maaler);
      const klipp = klippeflate(objekt, beskjaering);
      return klipp && elementer.length > 0
        ? [{ type: 'gruppe', avbildning: { skala: 1, dx: 0, dy: 0 }, klipp, elementer }]
        : elementer;
    }),
    ...synlig.kommentarer.flatMap((k) =>
      tegnMarkor(k.punkt.x, k.punkt.y, markorradius, k, numre.get(k.id) ?? 0, maaler),
    ),
  ];
}

function tegnObjekt(
  objekt: Objekt,
  bildeId: string,
  sladder: readonly Sladd[],
  maaler: Tekstmaaler,
): Tegneelement[] {
  switch (objekt.type) {
    case 'sladd':
      return [];
    case 'frihand':
      return [bane(frihandsbane(objekt.punkter), objekt, null, objekt.dekkevne)];
    case 'linje':
      return tegnPil(objekt.fra, objekt.til, objekt.spisser, objekt, objekt.dekkevne);
    case 'rektangel':
      return [
        bane(rektbane(objekt.rekt, objekt.hjorneradius), objekt, objekt.fyll, objekt.dekkevne),
      ];
    case 'ellipse':
      return [bane(ellipsebane(objekt.rekt), objekt, objekt.fyll, objekt.dekkevne)];
    case 'utsnitt':
      return tegnUtsnitt(objekt, bildeId, sladder);
    case 'tekstboks':
      return tegnTekstboks(objekt, maaler);
  }
}

const bane = (
  steg: Extract<Tegneelement, { type: 'bane' }>['steg'],
  strek: Strek | null,
  fyll: string | null,
  dekkevne: number,
): Tegneelement => ({
  type: 'bane',
  steg,
  strek: strek && { farge: strek.farge, tykkelse: strek.tykkelse },
  fyll,
  dekkevne,
});

const fylt = (r: Rekt, farge: string): Tegneelement => bane(rektbane(r), null, farge, 1);

function tegnPil(
  fra: { x: number; y: number },
  til: { x: number; y: number },
  spisser: ObjektAv<'linje'>['spisser'],
  strek: Strek,
  dekkevne: number,
): Tegneelement[] {
  const form = pilform(fra, til, spisser, strek.tykkelse);
  return [
    bane(linjebane([form.fra, form.til]), strek, null, dekkevne),
    ...form.spisser.map((s) => bane(linjebane(s, true), null, strek.farge, dekkevne)),
  ];
}

function tegnUtsnitt(
  utsnitt: ObjektAv<'utsnitt'>,
  bildeId: string,
  sladder: readonly Sladd[],
): Tegneelement[] {
  const { kilde, maal, ramme, forbindelse, dekkevne } = utsnitt;
  const start = { x: maal.x + maal.bredde / 2, y: maal.y + maal.hoyde / 2 };
  const slutt = { x: kilde.x + kilde.bredde / 2, y: kilde.y + kilde.hoyde / 2 };
  const tilMaal = plasser(kilde, maal.bredde / kilde.bredde, maal);
  const [fra, til] = [pekerstart(maal, 0, slutt), pekerstart(kilde, 0, start)];
  return [
    bane(rektbane(kilde), ramme, null, dekkevne),
    ...(forbindelse && fra && til ? [bane(linjebane([fra, til]), ramme, null, dekkevne)] : []),
    { type: 'bilde', bildeId, kilde, maal, dekkevne },
    ...sladder.flatMap((s) => {
      const flate = snitt(s.rekt, kilde);
      return flate ? [fylt(rektTil(tilMaal, flate), SLADDFARGE)] : [];
    }),
    bane(rektbane(maal), ramme, null, dekkevne),
  ];
}

function tegnTekstboks(boks: ObjektAv<'tekstboks'>, maaler: Tekstmaaler): Tegneelement[] {
  const { rekt, hjorneradius, pekerstrek, dekkevne } = boks;
  const oppsett = tekstboksoppsett(boks, maaler);
  const grunnlinje = maaler.grunnlinje(oppsett.skrift, oppsett.linjehoyde);
  const x = rekt.x + TEKSTBOKSLUFT.x * boks.skriftstorrelse;
  const y = rekt.y + TEKSTBOKSLUFT.y * boks.skriftstorrelse + grunnlinje;
  return [
    ...boks.pekere.flatMap((p) => {
      const start = pekerstart(rekt, hjorneradius, p.maal);
      return start ? tegnPil(start, p.maal, 'slutt', pekerstrek, dekkevne) : [];
    }),
    ...(boks.ramme || boks.bakgrunn
      ? [bane(rektbane(rekt, hjorneradius), boks.ramme, boks.bakgrunn, dekkevne)]
      : []),
    ...oppsett.linjer.flatMap((linje, i) =>
      linje.biter.map(
        (bit): Tegneelement => ({
          type: 'tekst',
          x: x + bit.x,
          y: y + i * oppsett.linjehoyde,
          tekst: bit.tekst,
          skrift: oppsett.skrift,
          farge: boks.tekstfarge,
          dekkevne,
        }),
      ),
    ),
  ];
}

/** Nummermarkøren ser lik ut på bildet og i listen under. */
export function tegnMarkor(
  x: number,
  y: number,
  radius: number,
  kommentar: Kommentar,
  nummer: number,
  maaler: Tekstmaaler,
): Tegneelement[] {
  const { familie, vekt, sperring } = tekststiler.markor;
  const tekst = String(nummer);
  const storrelse = radius * (tekst.length > 2 ? 0.95 : 1.2);
  const skrift = { familie, vekt, sperring, kursiv: false, storrelse };
  const flate = { x: x - radius, y: y - radius, bredde: 2 * radius, hoyde: 2 * radius };
  const bredde = maaler.bredde(tekst, skrift);
  // På en lys markør er både tallet og ringen mørke, ellers synes de ikke.
  const farge = lesbarTekstfarge(kommentar.farge);
  // Tall har omtrent samme høyde som store bokstaver, 0,7 av skriftstørrelsen.
  return [
    bane(ellipsebane(flate), { farge, tykkelse: radius * 0.18 }, kommentar.farge, 1),
    {
      type: 'tekst',
      x: hoyre(flate) - radius - bredde / 2,
      y: y + storrelse * 0.35,
      tekst,
      skrift,
      farge,
      dekkevne: 1,
    },
  ];
}
