import { nyId } from '../dokument/lag';
import type { Bildetilgang } from '../redigering/redaktor';

/** Bilder i minnet, frem til lagringen (sak #8) overtar. */
export function minnebilder(): Bildetilgang & { hentOriginal: (id: string) => Promise<Blob> } {
  const bilder = new Map<string, { blob: Blob; adresse: string }>();
  const finn = (id: string) => {
    const bilde = bilder.get(id);
    if (!bilde) throw new Error('Bildet finnes ikke lenger');
    return bilde;
  };
  return {
    leggTilBilde: async (blob) => {
      const tolket = await createImageBitmap(blob);
      const storrelse = { bredde: tolket.width, hoyde: tolket.height };
      tolket.close();
      const id = nyId();
      bilder.set(id, { blob, adresse: URL.createObjectURL(blob) });
      return { id, storrelse };
    },
    bildeadresse: (id) => finn(id).adresse,
    hentOriginal: async (id) => finn(id).blob,
  };
}
