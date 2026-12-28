import { GRENSER, type Storrelse } from '../dokument/skjema';
import { type Bildetype, lesBildehode } from './bildehode';

/** Et originalbilde. Id-en er SHA-256 av filen, så innholdet kan aldri endres. */
export interface Bildekilde {
  id: string;
  type: Bildetype;
  /** Etter EXIF-orientering, slik bildet vises. */
  storrelse: Storrelse;
  blob: Blob;
}

export const BILDEGRENSER = {
  filstorrelse: 100 * 1024 * 1024,
  piksler: 200_000_000,
} as const;

/** Meldingen er skrevet for brukeren. */
export class Bildefeil extends Error {
  override name = 'Bildefeil';
}

export async function sha256(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Målene slik nettleseren viser bildet. Feiler når bildet er skadet. */
async function dekodetStorrelse(blob: Blob): Promise<Storrelse> {
  const bilde = await createImageBitmap(blob);
  const storrelse = { bredde: bilde.width, hoyde: bilde.height };
  bilde.close();
  return storrelse;
}

/**
 * Eneste vei inn for bilder, både ved innliming og fra arbeidsfil.
 * @param maal byttes bare ut i tester, som ikke har nettleserens bildeleser.
 */
export async function lagBildekilde(fil: Blob, maal = dekodetStorrelse): Promise<Bildekilde> {
  if (fil.size > BILDEGRENSER.filstorrelse) throw new Bildefeil('Bildefilen er større enn 100 MB.');
  let data: Uint8Array<ArrayBuffer>;
  try {
    data = new Uint8Array(await fil.arrayBuffer());
  } catch {
    throw new Bildefeil('Bildefilen kunne ikke leses. Den kan være flyttet eller slettet.');
  }
  const hode = lesBildehode(data);
  if (!hode) throw new Bildefeil('Filen er ikke et bilde i PNG-, JPEG- eller WebP-format.');
  const { bredde, hoyde } = hode.storrelse;
  if (Math.max(bredde, hoyde) > GRENSER.bildeside || bredde * hoyde > BILDEGRENSER.piksler) {
    throw new Bildefeil(`Bildet er for stort (${bredde} × ${hoyde} piksler).`);
  }
  // Egen kopi: en fil fra disken blir uleselig hvis brukeren flytter den før den er lagret.
  const blob = new Blob([data], { type: hode.type });
  const [id, storrelse] = await Promise.all([
    sha256(data),
    maal(blob).catch(() => {
      throw new Bildefeil('Bildet er skadet og kan ikke åpnes.');
    }),
  ]);
  return { id, type: hode.type, storrelse, blob };
}
