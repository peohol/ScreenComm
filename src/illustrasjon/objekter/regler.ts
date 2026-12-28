import { forkort } from '../../dokument/forkort';
import type {
  Illustrasjon,
  Kommentar,
  Objekt,
  ObjektAv,
  Punkt,
  Storrelse,
} from '../../dokument/skjema';
import type { Tekstmaaler } from '../../gjengivelse/tekstmaal';

/** Nummermarkøren til en kommentar. I dokumentet er den en del av selve kommentaren. */
export type Nummermarkor = Kommentar & { type: 'kommentar' };
/** Alt som kan velges, flyttes og slettes på bildet. */
export type Markering = Objekt | Nummermarkor;

/** Det brukeren kan velge. Mål er i punkt på arket, slik at valget passer til alle bilder. */
export interface Utseende {
  farge: string;
  tykkelse: number;
  /** Fra 0 til 1. */
  dekkevne: number;
  fyll: string | null;
  /** Om en tekstboks har ramme. */
  ramme: boolean;
  hjorneradius: number;
  spisser: ObjektAv<'linje'>['spisser'];
  skriftstorrelse: number;
  /** Om det går en strek fra et forstørret utsnitt til detaljen det viser. */
  forbindelse: boolean;
}
export type Egenskap = keyof Utseende;

export interface Omgivelser {
  /** Kildepiksler per punkt på arket, fra `Illustrasjonsplass`. */
  punkt: number;
  /** Målene på originalbildet. */
  original: Storrelse;
  maaler: Tekstmaaler;
}

export interface Haandtak {
  id: string;
  navn: string;
  punkt: Punkt;
  /** `ende` og `maal` er hule, så detaljen de peker på, synes. `ny` lager noe når det dras. */
  art: 'hjorne' | 'kant' | 'ende' | 'maal' | 'ny';
  /** CSS-peker over håndtaket. */
  peker: string;
}

/** Alt redigeringen må vite om en objekttype. Rene funksjoner, i kildepiksler. */
export interface Objektregler<O extends Markering = Markering> {
  navn: (objekt: O) => string;
  /** Verktøyet som lager slike objekter. Bestemmer hvor nye standardvalg huskes. */
  verktoy: (objekt: O) => string;
  flytt: (objekt: O, dx: number, dy: number) => O;
  /** Markøren har fast størrelse på arket, så for den er `margin` regnet fra midten. */
  treffer: (objekt: O, punkt: Punkt, margin: number) => boolean;
  haandtak: (objekt: O, omgivelser: Omgivelser) => Haandtak[];
  /** Resultatet av å dra håndtaket fra slik objektet er, til punktet. */
  dra: (objekt: O, haandtak: string, til: Punkt, laast: boolean, omgivelser: Omgivelser) => O;
  /**
   * Punktet håndtaket faktisk havner på når det dras til `til`. Lupen viser dette. Kan utelates når
   * det alltid er `til`.
   */
  sikt?: (objekt: O, haandtak: string, til: Punkt, laast: boolean, omgivelser: Omgivelser) => Punkt;
  utseende: (objekt: O, omgivelser: Omgivelser) => Partial<Utseende>;
  medUtseende: (objekt: O, endring: Partial<Utseende>, omgivelser: Omgivelser) => O;
}

export type Bildemaal = Pick<Illustrasjon, 'beskjaering' | 'kildestorrelse'>;

export interface Tegnegrunnlag extends Omgivelser {
  /** Id til objektet som tegnes. Den er lik gjennom hele draget. */
  id: string;
  illustrasjon: Illustrasjon;
  utseende: Utseende;
  /** Retning eller proporsjoner er låst, med Shift eller bryteren. */
  laast: boolean;
}

/** Et verktøy brukeren tegner med. Nye verktøy får egen fil og tas med i `register.ts`. */
export interface Verktoy {
  id: string;
  navn: string;
  ikon: string;
  /** Valgene brukeren får, i rekkefølgen de vises. */
  egenskaper: readonly Egenskap[];
  /** Avvik fra `GRUNNUTSEENDE`. */
  standard: Partial<Utseende>;
  /** Verktøyet som hører til utseendet, når et valg gjør det til et annet: en pil uten spiss. */
  medValg?: (utseende: Utseende) => string;
  /** Trykk uten drag lager også et objekt. */
  klikk?: true;
  /** Et drag tegner alltid, også når det starter på det valgte objektet. */
  tegnerOver?: true;
  /** Brukes av og til. Et nytt bilde begynner med verktøyet brukeren hadde før dette. */
  engangs?: true;
  /**
   * Punktet et drag treffer, vist i lupen. Verktøy uten dette, som frihånd, peker ikke på ett
   * bestemt sted.
   */
  sikt?: (fra: Punkt, til: Punkt, laast: boolean, bilde: Bildemaal) => Punkt;
  /**
   * Objektet draget har laget så langt, eller null når det er for lite. Kalles ved hver
   * bevegelse med alle punktene, så et avbrutt drag ikke har noe å rydde opp.
   */
  lag: (punkter: readonly [Punkt, ...Punkt[]], grunnlag: Tegnegrunnlag) => Markering | null;
}

/** Begynnelsen av teksten, til navn som leses opp. */
export function iKorthet(tekst: string): string {
  return `«${forkort(tekst)}»`;
}

export const fellesfelt = ({ id, illustrasjon, utseende }: Tegnegrunnlag) => ({
  id,
  plassertI: illustrasjon.beskjaering,
  dekkevne: utseende.dekkevne,
});

export const strekfelt = ({ utseende, punkt }: Tegnegrunnlag) => ({
  farge: utseende.farge,
  tykkelse: utseende.tykkelse * punkt,
});

/** Feltene alle objekter med strek har felles. */
type MedStrek = Exclude<Objekt, { type: 'tekstboks' | 'utsnitt' | 'sladd' }>;

export const strekutseende = (o: MedStrek, { punkt }: Omgivelser) => ({
  farge: o.farge,
  tykkelse: o.tykkelse / punkt,
  dekkevne: o.dekkevne,
});

export const medStrek = <O extends MedStrek>(
  o: O,
  { farge = o.farge, tykkelse, dekkevne = o.dekkevne }: Partial<Utseende>,
  { punkt }: Omgivelser,
): O => ({
  ...o,
  farge,
  dekkevne,
  tykkelse: tykkelse === undefined ? o.tykkelse : tykkelse * punkt,
});
