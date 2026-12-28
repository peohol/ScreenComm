import { Fontsett, type Fremmedmaaler, skriftCss } from './fonter';

const adresser = import.meta.glob<string>('../design/fonter/*.ttf', {
  query: '?url',
  import: 'default',
  eager: true,
});

const MAALESTORRELSE = 100;
let lerret: OffscreenCanvasRenderingContext2D | null = null;

/** Nettleseren velger skrift og måler på samme måte her som når teksten står på arket. */
const maalFremmed: Fremmedmaaler = (tekst, skrift) => {
  lerret ??= new OffscreenCanvas(1, 1).getContext('2d');
  if (!lerret) throw new Error('Nettleseren kan ikke måle tekst');
  lerret.font = skriftCss(skrift, MAALESTORRELSE);
  return lerret.measureText(tekst).width / MAALESTORRELSE;
};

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
  ).then(async (filer) => {
    // Målingen av tegn som mangler, forutsetter at nettleseren også har skriftene klare.
    await Promise.all([...document.fonts].map((f) => f.load()));
    return new Fontsett(new Map(filer), maalFremmed);
  });
  lastet.catch(() => {
    lastet = undefined;
  });
  return lastet;
}
