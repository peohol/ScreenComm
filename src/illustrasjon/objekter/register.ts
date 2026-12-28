import { farger } from '../../design/dokumentstil';
import { ellipse, formverktoyene, rektangel } from './former';
import { frihand, pennverktoyene } from './frihand';
import { kommentar, nummermarkor } from './kommentar';
import { linje, linjeverktoyene } from './linje';
import type { Markering, Objektregler, Utseende, Verktoy } from './regler';
import { sladd, sladdeverktoyet } from './sladd';
import { tekstboks, tekstboksverktoyene } from './tekstboks';
import { utsnitt, utsnittsverktoyet } from './utsnitt';

/** Verktøyene i den rekkefølgen de står i linjen. Det første er klart ved aller første bilde. */
export const VERKTOY: readonly [Verktoy, ...Verktoy[]] = [
  tekstboksverktoyene[0],
  nummermarkor,
  tekstboksverktoyene[1],
  ...linjeverktoyene,
  ...formverktoyene,
  ...pennverktoyene,
  utsnittsverktoyet,
  sladdeverktoyet,
];

const REGLER: { [T in Markering['type']]: Objektregler<Extract<Markering, { type: T }>> } = {
  frihand,
  linje,
  rektangel,
  ellipse,
  tekstboks,
  utsnitt,
  sladd,
  kommentar,
};

export const reglerFor = <O extends Markering>(objekt: O): Objektregler<O> =>
  // TypeScript kan ikke følge at oppslaget på typen gir reglene for nettopp det objektet.
  REGLER[objekt.type] as unknown as Objektregler<O>;

export const finnVerktoy = (id: string): Verktoy | undefined => VERKTOY.find((v) => v.id === id);

export const GRUNNUTSEENDE: Utseende = {
  farge: farger[0]?.verdi ?? '#000000',
  tykkelse: 2.25,
  dekkevne: 1,
  fyll: null,
  ramme: true,
  hjorneradius: 4,
  spisser: 'slutt',
  skriftstorrelse: 11,
  forbindelse: true,
};
