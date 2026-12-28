/**
 * Eneste inngang til innhold som skal deles. Eksportene får dokumentet uten det som er skjult, og
 * nye pikselbilder av bare det tillatte området. De får aldri tilgang til originalfilene.
 */
import { type Nummerering, nummerer } from '../dokument/nummerering';
import { bunn, hoyre, snitt } from '../dokument/rekt';
import type { Dokument, Rekt, Storrelse } from '../dokument/skjema';
import { synligInnhold } from '../geometri/innhold';
import { type Sladd, sladderPerBilde } from '../geometri/synlighet';
import { type Ombryting, ombryt } from '../gjengivelse/ombryting';
import type { Bildeelement } from '../gjengivelse/tegneelement';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { type Utelatelse, utelatelser } from './utelatelser';

/** Delingen er stoppet. Meldingen er skrevet for brukeren. */
export class Delingsfeil extends Error {
  override name = 'Delingsfeil';
}

export interface Delingsbilde {
  /** Bare de tillatte pikslene. Alt annet er borte, ikke bare dekket til. */
  flate: OffscreenCanvas;
  /** Der bildet skal tegnes. Kan avvike med under én kildepiksel fra elementets mål. */
  maal: Rekt;
}

/** Henter bildet når det trengs, så mange store skjermbilder ikke ligger i minnet samtidig. */
export type Bildehenter = (element: Bildeelement) => Promise<Delingsbilde | null>;

export interface Delingsgrunnlag {
  dokument: Dokument;
  /** Numrene er de samme i alle formatene. */
  numre: Nummerering;
  ombryting: Ombryting;
  /** Det som er med i arbeidsdokumentet, men ikke blir delt. */
  utelatelser: Utelatelse[];
  /** Avviser med `Delingsfeil` når bildet ikke kan klargjøres trygt. Da skal ingenting deles. */
  bilde: Bildehenter;
}

export function klargjorForDeling(
  arbeidsdokument: Dokument,
  hentOriginal: (bildeId: string) => Promise<Blob>,
  maaler: Tekstmaaler,
): Delingsgrunnlag {
  const dokument = synligInnhold(arbeidsdokument);
  const sladder = sladderPerBilde(arbeidsdokument.blokker);
  const kilder = new Map<string, { nummer: number; storrelse: Storrelse }>();
  const numre = nummerer(dokument.blokker);
  for (const blokk of dokument.blokker) {
    if (blokk.type !== 'illustrasjon' || kilder.has(blokk.bildeId)) continue;
    kilder.set(blokk.bildeId, {
      nummer: numre.bilder.get(blokk.id) ?? 0,
      storrelse: blokk.kildestorrelse,
    });
  }

  return {
    dokument,
    numre,
    ombryting: ombryt(dokument, maaler),
    utelatelser: utelatelser(arbeidsdokument.blokker),
    bilde: async (element) => {
      const kilde = kilder.get(element.bildeId);
      if (!kilde) throw new Delingsfeil('Et bilde hører ikke til dokumentet. Ingenting er delt.');
      const original = await aapne(() => hentOriginal(element.bildeId), kilde.nummer);
      try {
        // Med andre mål ville sladden truffet feil sted.
        const { bredde, hoyde } = kilde.storrelse;
        if (original.width !== bredde || original.height !== hoyde) {
          throw new Delingsfeil(
            `Bilde ${kilde.nummer} har ikke de målene dokumentet venter, så sladd og beskjæring kan treffe feil. Ingenting er delt. Slett bildet og lim det inn på nytt.`,
          );
        }
        return tillatteBiter(original, element, sladder.get(element.bildeId) ?? []);
      } finally {
        original.close();
      }
    },
  };
}

async function aapne(hent: () => Promise<Blob>, nummer: number): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(await hent());
  } catch (arsak) {
    throw new Delingsfeil(
      `Bilde ${nummer} kunne ikke åpnes. Ingenting er delt. Prøv igjen, eller slett bildet og lim det inn på nytt.`,
      { cause: arsak },
    );
  }
}

function tillatteBiter(
  original: ImageBitmap,
  { kilde, maal }: Bildeelement,
  sladder: readonly Sladd[],
): Delingsbilde | null {
  // Bare hele piksler innenfor utsnittet, så ingen del av en bortskåret piksel følger med.
  const x = Math.ceil(kilde.x);
  const y = Math.ceil(kilde.y);
  const bredde = Math.floor(hoyre(kilde)) - x;
  const hoyde = Math.floor(bunn(kilde)) - y;
  if (bredde < 1 || hoyde < 1) return null;

  const flate = new OffscreenCanvas(bredde, hoyde);
  const ctx = flate.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Delingsfeil('Nettleseren kunne ikke klargjøre bildet. Ingenting er delt.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, bredde, hoyde);
  ctx.drawImage(original, -x, -y);
  ctx.fillStyle = '#000000';
  for (const { rekt: sladd } of sladder) {
    // Hver piksel sladden berører, dekkes helt.
    const [x0, y0] = [Math.floor(sladd.x) - x, Math.floor(sladd.y) - y];
    const [x1, y1] = [Math.ceil(hoyre(sladd)) - x, Math.ceil(bunn(sladd)) - y];
    const dekket = snitt(
      { x: 0, y: 0, bredde, hoyde },
      { x: x0, y: y0, bredde: x1 - x0, hoyde: y1 - y0 },
    );
    if (dekket) ctx.fillRect(dekket.x, dekket.y, dekket.bredde, dekket.hoyde);
  }

  const [sx, sy] = [maal.bredde / kilde.bredde, maal.hoyde / kilde.hoyde];
  return {
    flate,
    maal: {
      x: maal.x + (x - kilde.x) * sx,
      y: maal.y + (y - kilde.y) * sy,
      bredde: bredde * sx,
      hoyde: hoyde * sy,
    },
  };
}
