import { mellom } from '../../dokument/rekt';
import type { Objekt, ObjektAv, Punkt } from '../../dokument/skjema';
import { siktKvadrat } from '../../geometri/laas';
import { trefferEllipse, trefferRekt } from '../../geometri/treff';
import {
  type Egenskap,
  fellesfelt,
  medStrek,
  type Objektregler,
  strekfelt,
  strekutseende,
  type Tegnegrunnlag,
  type Verktoy,
} from './regler';
import { draRekt, flyttRekt, rekthaandtak, siktRekt } from './rekthaandtak';

type Rektangel = ObjektAv<'rektangel'>;
type Ellipse = ObjektAv<'ellipse'>;

const flytt = <O extends Rektangel | Ellipse>(o: O, dx: number, dy: number): O => ({
  ...o,
  rekt: flyttRekt(o.rekt, dx, dy),
});
const dra = <O extends Rektangel | Ellipse>(o: O, id: string, til: Punkt, laast: boolean): O => ({
  ...o,
  rekt: draRekt(o.rekt, id, til, laast),
});

const sikt = (o: Rektangel | Ellipse, id: string, til: Punkt, laast: boolean) =>
  siktRekt(o.rekt, id, til, laast);

export const rektangel: Objektregler<Rektangel> = {
  navn: () => 'Rektangel',
  verktoy: () => 'rektangel',
  flytt,
  dra,
  sikt,
  haandtak: (o) => rekthaandtak(o.rekt),
  treffer: (o, p, margin) => trefferRekt(p, o.rekt, margin + o.tykkelse / 2, o.fyll !== null),
  utseende: (o, omgivelser) => ({
    ...strekutseende(o, omgivelser),
    fyll: o.fyll,
    hjorneradius: o.hjorneradius / omgivelser.punkt,
  }),
  medUtseende: (o, endring, omgivelser) => ({
    ...medStrek(o, endring, omgivelser),
    fyll: endring.fyll === undefined ? o.fyll : endring.fyll,
    hjorneradius:
      endring.hjorneradius === undefined ? o.hjorneradius : endring.hjorneradius * omgivelser.punkt,
  }),
};

export const ellipse: Objektregler<Ellipse> = {
  navn: () => 'Ellipse',
  verktoy: () => 'ellipse',
  flytt,
  dra,
  sikt,
  haandtak: (o) => rekthaandtak(o.rekt),
  treffer: (o, p, margin) => trefferEllipse(p, o.rekt, margin + o.tykkelse / 2, o.fyll !== null),
  utseende: (o, omgivelser) => ({ ...strekutseende(o, omgivelser), fyll: o.fyll }),
  medUtseende: (o, endring, omgivelser) => ({
    ...medStrek(o, endring, omgivelser),
    fyll: endring.fyll === undefined ? o.fyll : endring.fyll,
  }),
};

const formverktoy = (
  id: string,
  navn: string,
  egenskaper: readonly Egenskap[],
  lag: (felt: Omit<Ellipse, 'type'>, grunnlag: Tegnegrunnlag) => Objekt,
): Verktoy => ({
  id,
  navn,
  ikon: id,
  egenskaper,
  standard: {},
  sikt: siktKvadrat,
  lag: (punkter, g) => {
    const [fra] = punkter;
    const rekt = mellom(fra, siktKvadrat(fra, punkter.at(-1) ?? fra, g.laast));
    if (rekt.bredde < g.punkt || rekt.hoyde < g.punkt) return null;
    return lag({ ...fellesfelt(g), ...strekfelt(g), rekt, fyll: g.utseende.fyll }, g);
  },
});

export const formverktoyene: readonly Verktoy[] = [
  formverktoy(
    'rektangel',
    'Rektangel',
    ['farge', 'fyll', 'tykkelse', 'hjorneradius', 'dekkevne'],
    (felt, g) => ({
      ...felt,
      type: 'rektangel',
      hjorneradius: g.utseende.hjorneradius * g.punkt,
    }),
  ),
  formverktoy('ellipse', 'Ellipse', ['farge', 'fyll', 'tykkelse', 'dekkevne'], (felt) => ({
    ...felt,
    type: 'ellipse',
  })),
];
