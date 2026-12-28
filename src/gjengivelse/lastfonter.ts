import { Fontsett } from './fonter';

const adresser = import.meta.glob<string>('../design/fonter/*.ttf', {
  query: '?url',
  import: 'default',
  eager: true,
});

let lastet: Promise<Fontsett> | undefined;

/** Fontene hentes én gang, fra samme adresser som stilarket, så nettleseren gjenbruker filene. */
export function lastFonter(): Promise<Fontsett> {
  lastet ??= Promise.all(
    Object.entries(adresser).map(async ([sti, adresse]) => {
      const svar = await fetch(adresse);
      if (!svar.ok) throw new Error(`Kunne ikke lese fonten ${sti}`);
      const navn = sti.replace(/^.*\/|\.ttf$/g, '');
      return [navn, new Uint8Array(await svar.arrayBuffer())] as const;
    }),
  ).then((filer) => new Fontsett(new Map(filer)));
  lastet.catch(() => {
    lastet = undefined;
  });
  return lastet;
}
