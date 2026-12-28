import { type Skrift, skriftCss } from '../gjengivelse/fonter';

/** Piksler per skriftstørrelse. Skarpt også når en overskrift skrives ut. */
const OPPLOSNING = 128;
const LUFT = 2;

export interface Fremmedbilde {
  flate: OffscreenCanvas;
  /** Plassen fra starten av grunnlinjen, som andel av skriftstørrelsen. y øker nedover. */
  x: number;
  y: number;
  bredde: number;
  hoyde: number;
}

/**
 * Emoji og andre tegn ingen av appens skrifter har, tegnet med maskinens egne. null når det ikke
 * er noe å se, som for spesielle mellomrom.
 */
export function tegnFremmed(tekst: string, skrift: Skrift, farge: string): Fremmedbilde | null {
  const oppsett = (ctx: OffscreenCanvasRenderingContext2D) => {
    // Uten kursiv, fordi lerretet ellers skråstiller emoji. Siden selv gjør ikke det.
    ctx.font = skriftCss({ ...skrift, kursiv: false }, OPPLOSNING);
    ctx.fillStyle = farge;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${skrift.sperring * OPPLOSNING}px`;
    return ctx;
  };
  const maal = oppsett(lerret(1, 1)).measureText(tekst);
  const venstre = Math.ceil(maal.actualBoundingBoxLeft) + LUFT;
  const topp = Math.ceil(maal.actualBoundingBoxAscent) + LUFT;
  const bredde = venstre + Math.ceil(maal.actualBoundingBoxRight) + LUFT;
  const hoyde = topp + Math.ceil(maal.actualBoundingBoxDescent) + LUFT;
  if (tekst.trim() === '' || bredde <= 2 * LUFT || hoyde <= 2 * LUFT) return null;

  const ctx = oppsett(lerret(bredde, hoyde));
  ctx.fillText(tekst, venstre, topp);
  return {
    flate: ctx.canvas,
    x: -venstre / OPPLOSNING,
    y: -topp / OPPLOSNING,
    bredde: bredde / OPPLOSNING,
    hoyde: hoyde / OPPLOSNING,
  };
}

function lerret(bredde: number, hoyde: number): OffscreenCanvasRenderingContext2D {
  const ctx = new OffscreenCanvas(bredde, hoyde).getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Nettleseren kunne ikke tegne teksten');
  return ctx;
}
