import type { ObjektAv, Punkt } from '../../dokument/skjema';
import { pluss, siktRetning } from '../../geometri/laas';
import { avstandTilLinje } from '../../geometri/treff';
import {
  fellesfelt,
  type Haandtak,
  medStrek,
  type Objektregler,
  strekfelt,
  strekutseende,
  type Verktoy,
} from './regler';

type Linje = ObjektAv<'linje'>;

const ende = (id: string, navn: string, punkt: Punkt): Haandtak => ({
  id,
  navn,
  punkt,
  art: 'ende',
  peker: 'move',
});

const verktoyFor = (spisser: Linje['spisser']) => (spisser === 'ingen' ? 'linje' : 'pil');

const sikt = (o: Linje, id: string, til: Punkt, laast: boolean) =>
  siktRetning(id === 'fra' ? o.til : o.fra, til, laast);

export const linje: Objektregler<Linje> = {
  navn: (o) => (o.spisser === 'ingen' ? 'Linje' : 'Pil'),
  verktoy: (o) => verktoyFor(o.spisser),
  flytt: (o, dx, dy) => ({ ...o, fra: pluss(o.fra, dx, dy), til: pluss(o.til, dx, dy) }),
  // Pilspissen er bredere enn streken, så den skal også kunne treffes.
  treffer: (o, p, margin) => avstandTilLinje(p, o.fra, o.til) <= margin + o.tykkelse,
  haandtak: (o) => [ende('fra', 'Start', o.fra), ende('til', 'Slutt', o.til)],
  dra: (o, id, til, laast) => ({ ...o, [id === 'fra' ? 'fra' : 'til']: sikt(o, id, til, laast) }),
  sikt,
  utseende: (o, omgivelser) => ({ ...strekutseende(o, omgivelser), spisser: o.spisser }),
  medUtseende: (o, endring, omgivelser) => ({
    ...medStrek(o, endring, omgivelser),
    spisser: endring.spisser ?? o.spisser,
  }),
};

const linjeverktoy = (id: string, navn: string, spisser: Linje['spisser']): Verktoy => ({
  id,
  navn,
  ikon: id,
  egenskaper: ['farge', 'tykkelse', 'spisser', 'dekkevne'],
  standard: { spisser },
  medValg: (u) => verktoyFor(u.spisser),
  sikt: siktRetning,
  lag: (punkter, g) => {
    const [fra] = punkter;
    const til = siktRetning(fra, punkter.at(-1) ?? fra, g.laast);
    if (Math.hypot(til.x - fra.x, til.y - fra.y) < g.punkt) return null;
    return {
      ...fellesfelt(g),
      ...strekfelt(g),
      type: 'linje',
      fra,
      til,
      spisser: g.utseende.spisser,
    };
  },
});

export const linjeverktoyene: readonly Verktoy[] = [
  linjeverktoy('pil', 'Pil', 'slutt'),
  linjeverktoy('linje', 'Linje', 'ingen'),
];
