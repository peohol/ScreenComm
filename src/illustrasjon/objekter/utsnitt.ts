import { bunn, harRekt, hoyre, mellom, senter, snitt, utvid } from '../../dokument/rekt';
import type { Illustrasjon, Objekt, ObjektAv, Rekt } from '../../dokument/skjema';
import { paaBildet } from '../../geometri/beskjaering';
import { omfang } from '../../geometri/former';
import { laasKvadrat, siktKvadrat } from '../../geometri/laas';
import { trefferRekt } from '../../geometri/treff';
import {
  fellesfelt,
  type Haandtak,
  type Objektregler,
  type Omgivelser,
  strekfelt,
  type Verktoy,
} from './regler';
import { draRekt, flyttRekt, HJORNER, rekthaandtak, siktRekt } from './rekthaandtak';

export type Utsnitt = ObjektAv<'utsnitt'>;

/** Håndtakene på detaljen utsnittet viser. De andre sitter på det forstørrede bildet. */
const KILDE = 'kilde';
const kildehjorne = (id: string) => `${KILDE}-${id}`;
/** Mindre detaljer enn dette, i punkt på arket, har bare plass til to håndtak. */
const PLASS_TIL_HJORNER = 30;
/** Den minste detaljen som kan vises, i kildepiksler. */
const MINSTE_KILDE = 4;

const hele = ({ original }: Omgivelser): Rekt => ({ x: 0, y: 0, ...original });

/** Samme forstørrelse og plassering, men en annen del av bildet. */
const medKilde = (o: Utsnitt, kilde: Rekt): Utsnitt => {
  const forstorrelse = o.maal.bredde / o.kilde.bredde;
  const bredde = kilde.bredde * forstorrelse;
  return { ...o, kilde, maal: { ...o.maal, bredde, hoyde: kilde.hoyde * forstorrelse } };
};

const klem = (verdi: number, minst: number, storst: number) =>
  Math.max(minst, Math.min(verdi, storst));

export const utsnitt: Objektregler<Utsnitt> = {
  navn: () => 'Forstørret utsnitt',
  verktoy: () => 'utsnitt',
  // Det forstørrede bildet flyttes og skaleres uten å endre hva det viser.
  flytt: (o, dx, dy) => ({ ...o, maal: flyttRekt(o.maal, dx, dy) }),
  dra: (o, id, til, laast, omgivelser) => {
    const bilde = hele(omgivelser);
    if (id === KILDE) {
      const { bredde, hoyde } = o.kilde;
      const x = klem(til.x - bredde / 2, 0, bilde.bredde - bredde);
      const y = klem(til.y - hoyde / 2, 0, bilde.hoyde - hoyde);
      return { ...o, kilde: { x, y, bredde, hoyde } };
    }
    const hjorne = HJORNER.find((h) => kildehjorne(h) === id);
    if (hjorne) {
      const kilde = snitt(draRekt(o.kilde, hjorne, til, laast), bilde);
      const stor = kilde && kilde.bredde >= MINSTE_KILDE && kilde.hoyde >= MINSTE_KILDE;
      return stor ? medKilde(o, kilde) : o;
    }
    // Sideforholdet er alltid låst, ellers blir detaljen fortegnet.
    const maal = draRekt(o.maal, id, til, true);
    return maal.bredde > 0 && maal.hoyde > 0 ? { ...o, maal } : o;
  },
  sikt: (o, id, til, laast, omgivelser) => {
    if (id === KILDE) return senter(utsnitt.dra(o, id, til, laast, omgivelser).kilde);
    const hjorne = HJORNER.find((h) => kildehjorne(h) === id);
    return hjorne
      ? paaBildet(siktRekt(o.kilde, hjorne, til, laast), hele(omgivelser))
      : siktRekt(o.maal, id, til, true);
  },
  haandtak: (o, { punkt }) => {
    const minst = PLASS_TIL_HJORNER * punkt;
    const plass = o.kilde.bredde >= minst && o.kilde.hoyde >= minst;
    return [
      ...rekthaandtak(o.maal, HJORNER),
      ...rekthaandtak(o.kilde, plass ? HJORNER : ['so']).map(
        (h): Haandtak => ({
          ...h,
          id: kildehjorne(h.id),
          navn: `Detaljen: ${h.navn.toLowerCase()}`,
        }),
      ),
      { id: KILDE, navn: 'Flytt detaljen', punkt: senter(o.kilde), art: 'maal', peker: 'move' },
    ];
  },
  treffer: (o, p, margin) =>
    trefferRekt(p, o.maal, margin, true) || trefferRekt(p, o.kilde, margin, false),
  utseende: (o, { punkt }) => ({
    farge: o.ramme.farge,
    tykkelse: o.ramme.tykkelse / punkt,
    dekkevne: o.dekkevne,
    forbindelse: o.forbindelse,
  }),
  medUtseende: (o, endring, { punkt }) => ({
    ...o,
    dekkevne: endring.dekkevne ?? o.dekkevne,
    forbindelse: endring.forbindelse ?? o.forbindelse,
    ramme: {
      farge: endring.farge ?? o.ramme.farge,
      tykkelse: endring.tykkelse === undefined ? o.ramme.tykkelse : endring.tykkelse * punkt,
    },
  }),
};

const FORSTORRELSE = { minst: 1.5, storst: 3 };
/** Luft mellom detaljen og det forstørrede bildet, i punkt på arket. */
const LUFT = 14;

const flate = (o: Objekt): Rekt => (o.type === 'tekstboks' ? o.rekt : omfang(o));

/**
 * Et sted ved siden av detaljen der utsnittet ikke dekker den, en sladd eller andre markeringer.
 * Finnes det ikke, legges det utenfor bildet, på den siden der arket har mest plass.
 */
function finnPlass(kilde: Rekt, { beskjaering: b, objekter }: Illustrasjon, punkt: number): Rekt {
  const forstorrelse = Math.max(
    Math.min(FORSTORRELSE.minst, b.bredde / kilde.bredde),
    Math.min(FORSTORRELSE.storst, (0.45 * b.bredde) / kilde.bredde, (0.45 * b.hoyde) / kilde.hoyde),
  );
  const [bredde, hoyde] = [kilde.bredde * forstorrelse, kilde.hoyde * forstorrelse];
  const luft = LUFT * punkt;
  const c = senter(kilde);
  const x = klem(c.x - bredde / 2, b.x + luft, hoyre(b) - bredde - luft);
  const y = klem(c.y - hoyde / 2, b.y + luft, bunn(b) - hoyde - luft);
  const steder = [
    { x: hoyre(kilde) + luft, y },
    { x: kilde.x - luft - bredde, y },
    { x, y: bunn(kilde) + luft },
    { x, y: kilde.y - luft - hoyde },
  ].map((p): Rekt => ({ ...p, bredde, hoyde }));
  const opptatt = [kilde, ...objekter.map(flate)];
  const ledig = steder.find((r) => harRekt(b, r) && !opptatt.some((o) => snitt(o, r)));
  if (ledig) return ledig;

  const under = b.bredde >= b.hoyde;
  const maal = under
    ? { x: klem(c.x - bredde / 2, b.x, hoyre(b) - bredde), y: bunn(b) + luft, bredde, hoyde }
    : { x: hoyre(b) + luft, y: klem(c.y - hoyde / 2, b.y, bunn(b) - hoyde), bredde, hoyde };
  // Forbi det som allerede står utenfor bildet på samme sted.
  for (const o of opptatt.toSorted((p, q) => (under ? bunn(p) - bunn(q) : hoyre(p) - hoyre(q)))) {
    if (!snitt(utvid(o, luft / 2), maal)) continue;
    if (under) maal.y = bunn(o) + luft;
    else maal.x = hoyre(o) + luft;
  }
  return maal;
}

export const utsnittsverktoyet: Verktoy = {
  id: 'utsnitt',
  navn: 'Forstørr utsnitt',
  ikon: 'utsnitt',
  egenskaper: ['farge', 'tykkelse', 'forbindelse'],
  standard: { tykkelse: 1.5 },
  engangs: true,
  sikt: (fra, til, laast, { beskjaering }) => paaBildet(siktKvadrat(fra, til, laast), beskjaering),
  lag: (punkter, g) => {
    const [fra] = punkter;
    const til = punkter.at(-1) ?? fra;
    const kilde = snitt(
      mellom(fra, g.laast ? laasKvadrat(fra, til) : til),
      g.illustrasjon.beskjaering,
    );
    const minst = Math.max(MINSTE_KILDE, 4 * g.punkt);
    if (!kilde || kilde.bredde < minst || kilde.hoyde < minst) return null;
    return {
      ...fellesfelt(g),
      type: 'utsnitt',
      kilde,
      maal: finnPlass(kilde, g.illustrasjon, g.punkt),
      ramme: strekfelt(g),
      forbindelse: g.utseende.forbindelse,
    };
  },
};
