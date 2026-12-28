import { visSnarvei } from '../../kommandoer/snarvei';

/** Nettleseren avviste kopieringen. Meldingen er skrevet for brukeren. */
export class Utklippsfeil extends Error {
  override name = 'Utklippsfeil';
}

/** Avvises kopieringen, må den som kaller, merke teksten, slik meldingen sier. */
export async function kopierTekst(tekst: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(tekst);
  } catch (arsak) {
    const slik = matchMedia('(pointer: coarse)').matches
      ? 'Hold på teksten og velg Kopier'
      : `Trykk ${visSnarvei('Mod-c')}`;
    throw new Utklippsfeil(
      `Nettleseren lot ikke appen kopiere, men teksten er merket for deg. ${slik}.`,
      { cause: arsak },
    );
  }
}

/** Tar imot et bilde som ikke er ferdig, fordi Safari krever at kopieringen starter i klikket. */
export async function kopierBilde(bilde: Promise<Blob>): Promise<void> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': bilde })]);
  } catch (arsak) {
    // Gikk det galt å lage bildet, er det den feilen brukeren må få se.
    await bilde;
    throw new Utklippsfeil('Nettleseren lot ikke appen kopiere bildet. Last det ned i stedet.', {
      cause: arsak,
    });
  }
}
