import { markeringspenn } from '../../design/dokumentstil';
import { omsluttende } from '../../dokument/rekt';
import { GRENSER, type ObjektAv, type Punkt } from '../../dokument/skjema';
import { laasRetning, pluss } from '../../geometri/laas';
import { avstandTilLinje } from '../../geometri/treff';
import {
  fellesfelt,
  medStrek,
  type Objektregler,
  strekfelt,
  strekutseende,
  type Verktoy,
} from './regler';
import { draRekt, HJORNER, rekthaandtak, siktRekt } from './rekthaandtak';

type Frihand = ObjektAv<'frihand'>;

export const frihand: Objektregler<Frihand> = {
  navn: (o) => (o.penn === 'markering' ? 'Markeringsstrek' : 'Frihåndsstrek'),
  verktoy: (o) => (o.penn === 'markering' ? 'markeringspenn' : 'frihand'),
  flytt: (o, dx, dy) => ({ ...o, punkter: o.punkter.map((p) => pluss(p, dx, dy)) }),
  treffer: ({ punkter, tykkelse }, p, margin) =>
    punkter.some(
      (til, i) => avstandTilLinje(p, punkter[i - 1] ?? til, til) <= margin + tykkelse / 2,
    ),
  // En helt rett strek har ingen flate å skalere, bare lengde. Da holder det å flytte den.
  haandtak: (o) => {
    const r = omsluttende(o.punkter);
    return r.bredde > 0 && r.hoyde > 0 ? rekthaandtak(r, HJORNER) : [];
  },
  dra: (o, id, til, laast) => {
    const fra = omsluttende(o.punkter);
    const ny = draRekt(fra, id, til, laast);
    const [sx, sy] = [ny.bredde / fra.bredde, ny.hoyde / fra.hoyde];
    return {
      ...o,
      punkter: o.punkter.map((p) => ({
        x: ny.x + (p.x - fra.x) * sx,
        y: ny.y + (p.y - fra.y) * sy,
      })),
    };
  },
  sikt: (o, id, til, laast) => siktRekt(omsluttende(o.punkter), id, til, laast),
  utseende: strekutseende,
  medUtseende: medStrek,
};

/** Så langt fra hverandre punktene minst skal ligge, i punkt på arket. */
const PUNKTAVSTAND = 1.5;

/**
 * Lett utjevning: punktene tynnes til jevn avstand, og hvert av dem trekkes litt mot naboene.
 * Start og slutt står der brukeren satte dem.
 */
export function jevnUt(punkter: readonly [Punkt, ...Punkt[]], avstand: number): Punkt[] {
  const [forste] = punkter;
  const siste = punkter.at(-1) ?? forste;
  const tynnet: Punkt[] = [forste];
  let forrige = forste;
  for (const p of punkter) {
    if (Math.hypot(p.x - forrige.x, p.y - forrige.y) < avstand) continue;
    tynnet.push(p);
    forrige = p;
  }
  if (forrige !== siste) tynnet.push(siste);
  const steg = Math.ceil(tynnet.length / GRENSER.punkterPerStrek);
  const beholdt = steg > 1 ? tynnet.filter((p, i) => i % steg === 0 || p === siste) : tynnet;
  return beholdt.map((p, i) => {
    const [for_, etter] = [beholdt[i - 1], beholdt[i + 1]];
    return for_ && etter
      ? { x: (for_.x + 2 * p.x + etter.x) / 4, y: (for_.y + 2 * p.y + etter.y) / 4 }
      : p;
  });
}

const pennverktoy = (penn: Frihand['penn'], felt: Pick<Verktoy, 'id' | 'navn' | 'standard'>) =>
  ({
    ...felt,
    ikon: felt.id,
    egenskaper: ['farge', 'tykkelse', 'dekkevne'],
    tegnerOver: true,
    lag: (punkter, g) => {
      const [fra] = punkter;
      return {
        ...fellesfelt(g),
        ...strekfelt(g),
        type: 'frihand',
        penn,
        punkter: g.laast
          ? [fra, laasRetning(fra, punkter.at(-1) ?? fra)]
          : jevnUt(punkter, PUNKTAVSTAND * g.punkt),
      };
    },
  }) satisfies Verktoy;

export const pennverktoyene: readonly Verktoy[] = [
  pennverktoy('penn', { id: 'frihand', navn: 'Frihånd', standard: {} }),
  pennverktoy('markering', {
    id: 'markeringspenn',
    navn: 'Markeringspenn',
    standard: { ...markeringspenn, tykkelse: 12 },
  }),
];
