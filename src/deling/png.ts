import { Arkiv } from '../dokument/arkiv';
import type { Nummerering } from '../dokument/nummerering';
import { bunn, hoyre } from '../dokument/rekt';
import { filnavn, visningstittel } from '../dokument/tittel';
import { plasser } from '../geometri/avbildning';
import { bildeforklaring } from '../gjengivelse/ombryting';
import { tegnIllustrasjon } from '../gjengivelse/tegnillustrasjon';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { Delingsfeil, type Delingsgrunnlag } from './klargjoring';
import { type Tegneflate, tegnFlate } from './lerret';

export interface Delingsfil {
  navn: string;
  innhold: Blob;
}

export interface Bildeoppsett extends Tegneflate {
  /** Piksler per punkt i den ferdige filen. Et helt antall piksler per kildepiksel. */
  skala: number;
}

/** Luft rundt bildet og forklaringen, i punkt. */
const MARG = 12;
/** Så smal kan en kommentar bli før den blir vanskelig å lese, i punkt. */
const MINSTE_TEKSTBREDDE = 240;
/** Er et lite bilde gjort større på arket, forstørres det til teksten er lesbar på en vanlig skjerm. */
const MINSTE_SKALA = 96 / 72;
/** Største lerret alle vanlige nettlesere tegner. Over dette blir bildet tomt uten feilmelding. */
const STORST = { side: 16_384, forstorret: 16_000_000, areal: 268_000_000 };

/**
 * Ett bilde slik det ser ut på arket, i skjermbildets egen oppløsning. Med forklaring får det
 * «Bilde 2» og kommentarene under, så det kan forstås alene.
 */
export function bildeoppsett(
  { dokument, numre, ombryting }: Delingsgrunnlag,
  illustrasjonId: string,
  maaler: Tekstmaaler,
  form: 'med forklaring' | 'uten forklaring',
): Bildeoppsett {
  const illustrasjon = dokument.blokker.find(
    (b) => b.type === 'illustrasjon' && b.id === illustrasjonId,
  );
  const plass = ombryting.plass.get(illustrasjonId);
  if (illustrasjon?.type !== 'illustrasjon' || !plass) {
    throw new Delingsfeil('Bildet finnes ikke lenger i dokumentet. Ingenting er delt.');
  }

  // Hele kildepiksler, så skjermbildet ikke blir uskarpt av å ligge mellom to piksler.
  const { ramme, tilArk, markorradius } = plass;
  const [x, y] = [Math.floor(ramme.x), Math.floor(ramme.y)];
  const piksler = { bredde: Math.ceil(hoyre(ramme)) - x, hoyde: Math.ceil(bunn(ramme)) - y };
  const forstorring = Math.ceil(MINSTE_SKALA * tilArk.skala - 1e-9);
  const forStort = piksler.bredde * piksler.hoyde * forstorring ** 2 > STORST.forstorret;
  const skala = (forStort ? 1 : Math.max(1, forstorring)) / tilArk.skala;
  const bilde = {
    bredde: piksler.bredde * tilArk.skala,
    hoyde: piksler.hoyde * tilArk.skala,
  };

  const medForklaring = form === 'med forklaring';
  const marg = medForklaring ? Math.round(MARG * skala) / skala : 0;
  const bredde =
    medForklaring && illustrasjon.kommentarer.length > 0
      ? Math.max(bilde.bredde, MINSTE_TEKSTBREDDE)
      : bilde.bredde;
  const forklaring = medForklaring
    ? bildeforklaring(illustrasjon, numre, bredde, maaler)
    : { elementer: [], hoyde: 0 };

  const flate = {
    bredde: bredde + 2 * marg,
    hoyde: bilde.hoyde + forklaring.hoyde + 2 * marg,
    elementer: [
      {
        type: 'gruppe' as const,
        avbildning: plasser({ x, y }, tilArk.skala, { x: marg, y: marg }),
        klipp: null,
        elementer: tegnIllustrasjon(illustrasjon, numre.kommentarer, markorradius, maaler),
      },
      {
        type: 'gruppe' as const,
        avbildning: { skala: 1, dx: marg, dy: marg + bilde.hoyde },
        klipp: null,
        elementer: forklaring.elementer,
      },
    ],
  };
  return {
    ...flate,
    skala: Math.min(
      skala,
      STORST.side / Math.max(flate.bredde, flate.hoyde),
      Math.sqrt(STORST.areal / (flate.bredde * flate.hoyde)),
    ),
  };
}

/** Nye piksler uten metadata. */
export async function lagPng(
  oppsett: Bildeoppsett,
  grunnlag: Pick<Delingsgrunnlag, 'bilde'>,
  maaler: Tekstmaaler,
): Promise<Blob> {
  const flate = await tegnFlate(oppsett, oppsett.skala, grunnlag, maaler);
  return flate.convertToBlob({ type: 'image/png' });
}

/** Like mange sifre i alle, så filene står i riktig rekkefølge i en mappe. */
export function bildefilnavn(illustrasjonId: string, { bilder }: Nummerering): string {
  const sifre = String(bilder.size).length;
  return `bilde-${String(bilder.get(illustrasjonId)).padStart(sifre, '0')}.png`;
}

/** Ett bilde med nummerforklaringer. */
export async function lagBildefil(
  grunnlag: Delingsgrunnlag,
  illustrasjonId: string,
  maaler: Tekstmaaler,
): Promise<Delingsfil> {
  const oppsett = bildeoppsett(grunnlag, illustrasjonId, maaler, 'med forklaring');
  const tillegg = ` – bilde ${grunnlag.numre.bilder.get(illustrasjonId)}`;
  return {
    navn: filnavn(visningstittel(grunnlag.dokument), 'png', tillegg),
    innhold: await lagPng(oppsett, grunnlag, maaler),
  };
}

/** Alle bildene, til å legge ved en prompt. Ett bilde blir en PNG, flere blir en ZIP. */
export async function lagBildepakke(
  grunnlag: Delingsgrunnlag,
  maaler: Tekstmaaler,
): Promise<Delingsfil> {
  const [forste, ...flere] = grunnlag.numre.bilder.keys();
  if (!forste) throw new Delingsfeil('Dokumentet har ingen bilder. Ingenting er delt.');
  if (flere.length === 0) return lagBildefil(grunnlag, forste, maaler);
  const arkiv = new Arkiv();
  for (const id of [forste, ...flere]) {
    const { innhold } = await lagBildefil(grunnlag, id, maaler);
    await arkiv.leggTilBilde(bildefilnavn(id, grunnlag.numre), innhold);
  }
  return {
    navn: filnavn(visningstittel(grunnlag.dokument), 'zip', ' – bilder'),
    innhold: arkiv.ferdig(),
  };
}
