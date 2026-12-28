/**
 * Eneste inngang til innhold som skal deles. Eksportene får dokumentet uten det som er skjult, og
 * nye pikselbilder av bare det tillatte området. De får aldri tilgang til originalfilene.
 */
import { bunn, hoyre, snitt } from '../dokument/rekt';
import type { Dokument, Rekt } from '../dokument/skjema';
import { synligInnhold } from '../geometri/innhold';
import { type Ombryting, ombryt } from '../gjengivelse/ombryting';
import type { Bildeelement, Tegneelement } from '../gjengivelse/tegneelement';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';

export interface Delingsbilde {
  piksler: ImageData;
  /** Der bildet skal tegnes. Kan avvike med under én kildepiksel fra elementets mål. */
  maal: Rekt;
}

export interface Delingsgrunnlag {
  dokument: Dokument;
  ombryting: Ombryting;
  bilde: (element: Bildeelement) => Delingsbilde | null;
}

export async function klargjorForDeling(
  arbeidsdokument: Dokument,
  hentOriginal: (bildeId: string) => Promise<Blob>,
  maaler: Tekstmaaler,
): Promise<Delingsgrunnlag> {
  const dokument = synligInnhold(arbeidsdokument);
  const ombryting = ombryt(dokument, maaler);
  const sladder = sladderPerBilde(arbeidsdokument);
  const bilder = new Map<Bildeelement, Delingsbilde | null>();

  const elementer = ombryting.ark.flatMap((ark) => bildeelementer(ark.elementer));
  for (const [bildeId, gruppe] of Map.groupBy(elementer, (e) => e.bildeId)) {
    const original = await createImageBitmap(await hentOriginal(bildeId));
    try {
      for (const element of gruppe) {
        bilder.set(element, tillatteBiter(original, element, sladder.get(bildeId) ?? []));
      }
    } finally {
      original.close();
    }
  }
  return { dokument, ombryting, bilde: (element) => bilder.get(element) ?? null };
}

/** En sladd gjelder alle visninger av samme bildekilde, også i andre illustrasjoner. */
function sladderPerBilde(dokument: Dokument): Map<string, Rekt[]> {
  const sladder = new Map<string, Rekt[]>();
  for (const blokk of dokument.blokker) {
    if (blokk.type !== 'illustrasjon') continue;
    const rekter = blokk.objekter.filter((o) => o.type === 'sladd').map((o) => o.rekt);
    sladder.set(blokk.bildeId, [...(sladder.get(blokk.bildeId) ?? []), ...rekter]);
  }
  return sladder;
}

const bildeelementer = (elementer: readonly Tegneelement[]): Bildeelement[] =>
  elementer.flatMap((e) =>
    e.type === 'bilde' ? [e] : e.type === 'gruppe' ? bildeelementer(e.elementer) : [],
  );

function tillatteBiter(
  original: ImageBitmap,
  { kilde, maal }: Bildeelement,
  sladder: readonly Rekt[],
): Delingsbilde | null {
  // Bare hele piksler innenfor utsnittet, så ingen del av en bortskåret piksel følger med.
  const x = Math.ceil(kilde.x);
  const y = Math.ceil(kilde.y);
  const bredde = Math.floor(hoyre(kilde)) - x;
  const hoyde = Math.floor(bunn(kilde)) - y;
  if (bredde < 1 || hoyde < 1) return null;

  const flate = new OffscreenCanvas(bredde, hoyde);
  const ctx = flate.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Nettleseren kunne ikke klargjøre bildet');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, bredde, hoyde);
  ctx.drawImage(original, -x, -y);
  ctx.fillStyle = '#000000';
  for (const sladd of sladder) {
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
    piksler: ctx.getImageData(0, 0, bredde, hoyde),
    maal: {
      x: maal.x + (x - kilde.x) * sx,
      y: maal.y + (y - kilde.y) * sy,
      bredde: bredde * sx,
      hoyde: hoyde * sy,
    },
  };
}
