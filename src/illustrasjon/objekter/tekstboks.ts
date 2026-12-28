import { tekstfarge } from '../../design/dokumentstil';
import { nyId } from '../../dokument/lag';
import { bunn, hoyre, mellom, senter } from '../../dokument/rekt';
import type { ObjektAv, Peker, Punkt, Rekt } from '../../dokument/skjema';
import { pekerstart } from '../../geometri/former';
import { pluss, siktKvadrat, siktRetning } from '../../geometri/laas';
import { avstandTilLinje, trefferRekt } from '../../geometri/treff';
import { TEKSTBOKSLUFT, tekstboksoppsett } from '../../gjengivelse/tekstboks';
import {
  fellesfelt,
  type Haandtak,
  type Objektregler,
  type Omgivelser,
  strekfelt,
  type Tegnegrunnlag,
  type Verktoy,
} from './regler';
import { draRekt, flyttRekt, rekthaandtak } from './rekthaandtak';

export type Tekstboks = ObjektAv<'tekstboks'>;

/** Mål i punkt på arket. */
const MINSTE_BREDDE = 36;
const STORSTE_BREDDE = 170;
const TYNNESTE_PEKER = 1.5;

/** Håndtaket som lager en ny peker når det dras. */
export const NY_PEKER = 'ny-peker';

const HVIT = '#FFFFFF';
/** Blekk på lyse bakgrunner og hvit på mørke, slik at teksten alltid kan leses. */
export function lesbarTekstfarge(bakgrunn: string | null): string {
  if (!bakgrunn) return tekstfarge;
  const lysstyrke = (farge: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
      const k = Number.parseInt(farge.slice(i, i + 2), 16) / 255;
      return k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [bak, blekk] = [lysstyrke(bakgrunn), lysstyrke(tekstfarge)];
  return 1.05 / (bak + 0.05) > (bak + 0.05) / (blekk + 0.05) ? HVIT : tekstfarge;
}

/** Høyden følger alltid teksten. */
export const medHoyde = (boks: Tekstboks, { maaler }: Omgivelser): Tekstboks => {
  const { hoyde } = tekstboksoppsett(boks, maaler);
  return hoyde === boks.rekt.hoyde ? boks : { ...boks, rekt: { ...boks.rekt, hoyde } };
};

/**
 * Boksen med ny tekst. Med `autobredde` følger også bredden teksten, og siden som vender mot
 * målet, står i ro, så pekeren ikke vandrer mens brukeren skriver.
 */
export function medTekst(
  boks: Tekstboks,
  tekst: string,
  autobredde: boolean,
  omgivelser: Omgivelser,
): Tekstboks {
  const ny = { ...boks, tekst };
  if (!autobredde) return medHoyde(ny, omgivelser);
  const { punkt, maaler } = omgivelser;
  const { linjer } = tekstboksoppsett(
    { ...ny, rekt: { ...ny.rekt, bredde: STORSTE_BREDDE * punkt } },
    maaler,
  );
  const lengst = Math.max(...linjer.map((l) => l.biter.reduce((sum, b) => sum + b.bredde, 0)));
  // Litt ekstra, så ingen linje brytes på grunn av avrunding.
  const luft = 2 * TEKSTBOKSLUFT.x * boks.skriftstorrelse + 1.5 * punkt;
  const bredde = Math.min(STORSTE_BREDDE, Math.max(MINSTE_BREDDE, (lengst + luft) / punkt)) * punkt;
  return forankre(boks, medHoyde({ ...ny, rekt: { ...ny.rekt, bredde } }, omgivelser));
}

function forankre({ rekt: for_, pekere }: Tekstboks, etter: Tekstboks): Tekstboks {
  const maal = pekere[0]?.maal;
  if (!maal) return etter;
  const { bredde, hoyde } = etter.rekt;
  const x =
    maal.x < for_.x
      ? for_.x
      : maal.x > hoyre(for_)
        ? hoyre(for_) - bredde
        : senter(for_).x - bredde / 2;
  const y = maal.y > bunn(for_) ? bunn(for_) - hoyde : for_.y;
  return { ...etter, rekt: { x, y, bredde, hoyde } };
}

/** En ny peker med et mål rett under boksen, klar til å dras videre. */
export function medNyPeker(boks: Tekstboks, { punkt }: Omgivelser): [Tekstboks, Peker] {
  const c = senter(boks.rekt);
  const forskyvning = boks.pekere.length * 14 * punkt;
  const peker = {
    id: nyId(),
    maal: { x: c.x + forskyvning, y: bunn(boks.rekt) + 40 * punkt },
  };
  return [{ ...boks, pekere: [...boks.pekere, peker] }, peker];
}

const nypekerpunkt = ({ rekt, pekere }: Tekstboks, punkt: number): Punkt => {
  // Under boksen, eller over når en peker allerede går ned derfra.
  const opptatt = pekere.some(
    (p) => p.maal.y > bunn(rekt) && Math.abs(p.maal.x - senter(rekt).x) < rekt.bredde / 2,
  );
  return { x: senter(rekt).x, y: opptatt ? rekt.y - 13 * punkt : bunn(rekt) + 13 * punkt };
};

export const tekstboks: Objektregler<Tekstboks> = {
  navn: (o) => {
    const [linje = ''] = o.tekst.trim().split('\n');
    const kort = linje.length > 40 ? `${linje.slice(0, 40)}…` : linje;
    return kort ? `Tekstboks «${kort}»` : 'Tekstboks';
  },
  verktoy: (o) => (o.pekere.length > 0 ? 'tekstboks-peker' : 'tekstboks'),
  flytt: (o, dx, dy) => ({ ...o, rekt: flyttRekt(o.rekt, dx, dy) }),
  treffer: (o, p, margin) =>
    trefferRekt(p, o.rekt, margin, true) ||
    o.pekere.some(({ maal }) => {
      const start = pekerstart(o.rekt, o.hjorneradius, maal);
      return !!start && avstandTilLinje(p, start, maal) <= margin + o.pekerstrek.tykkelse;
    }),
  haandtak: (o, { punkt }) => [
    ...rekthaandtak(o.rekt, ['v', 'o']),
    // Et mål inne i boksen har ingen synlig peker, og håndtaket ville ligget oppå teksten.
    ...o.pekere.flatMap((p, i): Haandtak[] =>
      pekerstart(o.rekt, o.hjorneradius, p.maal)
        ? [
            {
              id: p.id,
              navn: o.pekere.length > 1 ? `Peker ${i + 1}` : 'Peker',
              punkt: p.maal,
              art: 'maal',
              peker: 'move',
            },
          ]
        : [],
    ),
    {
      id: NY_PEKER,
      navn: 'Dra ut en ny peker',
      punkt: nypekerpunkt(o, punkt),
      art: 'ny',
      peker: 'crosshair',
    },
  ],
  dra: (o, id, til, laast, omgivelser) => {
    const mot = siktRetning(senter(o.rekt), til, laast);
    if (id === NY_PEKER) {
      // Id-en følger av boksen, så den er lik gjennom hele draget og ny for hver peker.
      return { ...o, pekere: [...o.pekere, { id: nypekerId(o), maal: mot }] };
    }
    if (o.pekere.some((p) => p.id === id)) {
      return { ...o, pekere: o.pekere.map((p) => (p.id === id ? { ...p, maal: mot } : p)) };
    }
    const minst = MINSTE_BREDDE * omgivelser.punkt;
    const x =
      id === 'v' ? Math.min(til.x, hoyre(o.rekt) - minst) : Math.max(til.x, o.rekt.x + minst);
    const rekt = draRekt(o.rekt, id, { x, y: til.y }, false);
    return medHoyde({ ...o, rekt: { ...rekt, y: o.rekt.y } }, omgivelser);
  },
  // Sidene følger pekeren, og alt annet er pekerspisser.
  sikt: (o, id, til, laast) =>
    id === 'v' || id === 'o' ? til : siktRetning(senter(o.rekt), til, laast),
  utseende: (o, { punkt }) => ({
    farge: o.ramme?.farge ?? o.pekerstrek.farge,
    tykkelse: o.pekerstrek.tykkelse / punkt,
    dekkevne: o.dekkevne,
    fyll: o.bakgrunn,
    ramme: o.ramme !== null,
    hjorneradius: o.hjorneradius / punkt,
    skriftstorrelse: o.skriftstorrelse / punkt,
  }),
  medUtseende: (o, endring, omgivelser) => {
    const { punkt } = omgivelser;
    const strek = {
      farge: endring.farge ?? o.pekerstrek.farge,
      tykkelse: endring.tykkelse === undefined ? o.pekerstrek.tykkelse : endring.tykkelse * punkt,
    };
    const bakgrunn = endring.fyll === undefined ? o.bakgrunn : endring.fyll;
    const ny: Tekstboks = {
      ...o,
      dekkevne: endring.dekkevne ?? o.dekkevne,
      pekerstrek: strek,
      ramme: (endring.ramme ?? o.ramme !== null) ? strek : null,
      bakgrunn,
      tekstfarge: endring.fyll === undefined ? o.tekstfarge : lesbarTekstfarge(bakgrunn),
      hjorneradius:
        endring.hjorneradius === undefined ? o.hjorneradius : endring.hjorneradius * punkt,
      skriftstorrelse:
        endring.skriftstorrelse === undefined ? o.skriftstorrelse : endring.skriftstorrelse * punkt,
    };
    return medHoyde(ny, omgivelser);
  },
};

const nypekerId = (o: Tekstboks) =>
  `${o.id}-p${1 + Math.max(0, ...o.pekere.map((p) => Number(/-p(\d+)$/.exec(p.id)?.[1] ?? 0)))}`;

const EGENSKAPER = [
  'farge',
  'fyll',
  'skriftstorrelse',
  'tykkelse',
  'hjorneradius',
  'dekkevne',
] as const;

function lagBoks(rekt: Rekt, pekere: Peker[], g: Tegnegrunnlag): Tekstboks {
  const { utseende, punkt } = g;
  const strek = strekfelt(g);
  return medHoyde(
    {
      ...fellesfelt(g),
      type: 'tekstboks',
      rekt,
      tekst: '',
      skriftstorrelse: utseende.skriftstorrelse * punkt,
      tekstfarge: lesbarTekstfarge(utseende.fyll),
      bakgrunn: utseende.fyll,
      ramme: utseende.ramme ? strek : null,
      hjorneradius: utseende.hjorneradius * punkt,
      pekerstrek: strek,
      pekere,
    },
    g,
  );
}

/** Boksen med siden som vender mot målet, midt på `ved`. */
function boksVed(ved: Punkt, maal: Punkt, g: Tegnegrunnlag): Tekstboks {
  const pekere = [{ id: `${g.id}-p1`, maal }];
  const bredde = 2 * MINSTE_BREDDE * g.punkt;
  const boks = lagBoks({ ...ved, bredde, hoyde: 0 }, pekere, g);
  const { hoyde } = boks.rekt;
  const [dx, dy] = [ved.x - maal.x, ved.y - maal.y];
  const plass =
    Math.abs(dx) >= Math.abs(dy)
      ? pluss(ved, dx < 0 ? -bredde : 0, -hoyde / 2)
      : pluss(ved, -bredde / 2, dy < 0 ? -hoyde : 0);
  return { ...boks, rekt: { ...plass, bredde, hoyde } };
}

export const tekstboksverktoyene: readonly Verktoy[] = [
  {
    id: 'tekstboks-peker',
    navn: 'Tekstboks med peker',
    ikon: 'tekstboks-peker',
    egenskaper: EGENSKAPER,
    standard: { fyll: HVIT, tykkelse: 1.5 },
    klikk: true,
    // Draget går fra målet dit teksten skal stå. Det er målet som må treffe.
    sikt: (maal) => maal,
    lag: (punkter, g) => {
      const [maal] = punkter;
      const siste = punkter.at(-1) ?? maal;
      if (siste !== maal) return boksVed(siktRetning(maal, siste, g.laast), maal, g);
      // Et trykk: boksen settes på den siden av målet der bildet har mest plass.
      const side = maal.x > senter(g.illustrasjon.beskjaering).x ? -1 : 1;
      return boksVed(pluss(maal, side * 44 * g.punkt, -20 * g.punkt), maal, g);
    },
  },
  {
    id: 'tekstboks',
    navn: 'Tekstboks',
    ikon: 'tekstboks',
    egenskaper: EGENSKAPER,
    standard: { fyll: HVIT, tykkelse: TYNNESTE_PEKER },
    klikk: true,
    sikt: siktKvadrat,
    lag: (punkter, g) => {
      const [fra] = punkter;
      const rekt = mellom(fra, siktKvadrat(fra, punkter.at(-1) ?? fra, g.laast));
      const minst = MINSTE_BREDDE * g.punkt;
      if (rekt.bredde >= minst) return lagBoks(rekt, [], g);
      return lagBoks({ ...rekt, bredde: 2 * minst }, [], g);
    },
  },
];
