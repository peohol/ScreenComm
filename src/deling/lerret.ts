import type { Ark } from '../gjengivelse/ombryting';
import type { Banesteg, Tegneelement } from '../gjengivelse/tegneelement';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { tegnFremmed } from './fremmedtegn';
import type { Delingsgrunnlag } from './klargjoring';

type Kontekst = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * Tegner de samme elementene som PDF-en, med de samme glyfene på de samme plassene, for
 * forhåndsvisning og bildefiler. Bildene hentes ferdig klargjort før noe tegnes.
 */
export async function tegnPaaLerret(
  ctx: Kontekst,
  elementer: readonly Tegneelement[],
  { bilde }: Pick<Delingsgrunnlag, 'bilde'>,
  maaler: Tekstmaaler,
): Promise<void> {
  for (const e of elementer) {
    ctx.save();
    if (e.type === 'gruppe') {
      const { skala, dx, dy } = e.avbildning;
      ctx.transform(skala, 0, 0, skala, dx, dy);
      if (e.klipp) {
        ctx.beginPath();
        ctx.rect(e.klipp.x, e.klipp.y, e.klipp.bredde, e.klipp.hoyde);
        ctx.clip();
      }
      await tegnPaaLerret(ctx, e.elementer, { bilde }, maaler);
    } else {
      ctx.globalAlpha = e.dekkevne;
      if (e.type === 'tekst') tegnTekst(ctx, e, maaler);
      else if (e.type === 'bane') tegnBane(ctx, e);
      else {
        const klart = await bilde(e);
        if (klart) {
          const { x, y, bredde, hoyde } = klart.maal;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(klart.flate, x, y, bredde, hoyde);
        }
      }
    }
    ctx.restore();
  }
}

/** Et ark, eller et bilde med forklaring. Mål og elementer i punkt. */
export type Tegneflate = Pick<Ark, 'bredde' | 'hoyde' | 'elementer'>;

/** Tegner på hvit bunn. `skala` er piksler per punkt. */
export async function tegnFlate(
  { bredde, hoyde, elementer }: Tegneflate,
  skala: number,
  grunnlag: Pick<Delingsgrunnlag, 'bilde'>,
  maaler: Tekstmaaler,
): Promise<OffscreenCanvas> {
  const flate = new OffscreenCanvas(Math.round(bredde * skala), Math.round(hoyde * skala));
  const ctx = flate.getContext('2d');
  if (!ctx) throw new Error('Nettleseren kunne ikke tegne innholdet');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, flate.width, flate.height);
  ctx.scale(skala, skala);
  await tegnPaaLerret(ctx, elementer, grunnlag, maaler);
  return flate;
}

function tegnBane(ctx: Kontekst, e: Extract<Tegneelement, { type: 'bane' }>) {
  ctx.beginPath();
  for (const steg of e.steg) banesteg(ctx, steg);
  if (e.fyll) {
    ctx.fillStyle = e.fyll;
    ctx.fill();
  }
  if (e.strek) {
    ctx.strokeStyle = e.strek.farge;
    ctx.lineWidth = e.strek.tykkelse;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function banesteg(ctx: Kontekst, steg: Banesteg) {
  switch (steg[0]) {
    case 'M':
      return ctx.moveTo(steg[1], steg[2]);
    case 'L':
      return ctx.lineTo(steg[1], steg[2]);
    case 'C':
      return ctx.bezierCurveTo(steg[1], steg[2], steg[3], steg[4], steg[5], steg[6]);
    case 'Z':
      return ctx.closePath();
  }
}

/** Omrissene er i fontens egne enheter og brukes om igjen i alle størrelser. */
const omriss = new WeakMap<object, Path2D>();

function tegnTekst(
  ctx: Kontekst,
  { tekst, skrift, farge, x, y }: Extract<Tegneelement, { type: 'tekst' }>,
  maaler: Tekstmaaler,
) {
  const { storrelse } = skrift;
  ctx.fillStyle = farge;
  for (const lop of maaler.plasser(tekst, skrift).lop) {
    if (lop.snitt === null) {
      const f = tegnFremmed(lop.tekst, skrift, farge);
      if (!f) continue;
      ctx.drawImage(
        f.flate,
        x + lop.x + f.x * storrelse,
        y + f.y * storrelse,
        f.bredde * storrelse,
        f.hoyde * storrelse,
      );
      continue;
    }
    const enhet = storrelse / maaler.fonter.font(lop.snitt).unitsPerEm;
    ctx.save();
    ctx.translate(x + lop.x, y);
    // Fonten regner oppover fra grunnlinjen.
    ctx.scale(enhet, -enhet);
    for (const { glyf, frem } of lop.glyfer) {
      let bane = omriss.get(glyf);
      if (!bane) {
        bane = new Path2D(glyf.path.toSVG());
        omriss.set(glyf, bane);
      }
      ctx.fill(bane);
      ctx.translate(frem / enhet, 0);
    }
    ctx.restore();
  }
}
