import type { Rekt } from '../dokument/skjema';
import { skriftstabel } from '../gjengivelse/fonter';
import type { Banesteg, Tegneelement } from '../gjengivelse/tegneelement';

/** Tegner de samme elementene som PDF-en, som SVG. Bildet må ha kjent størrelse for å kunne klippes. */
export function Tegning({
  elementer,
  bilde,
}: {
  elementer: readonly Tegneelement[];
  /** Trengs bare når elementene har bilder. */
  bilde?: { adresse: string; bredde: number; hoyde: number };
}) {
  return elementer.map((e, i) => {
    switch (e.type) {
      case 'bane':
        return (
          <path
            // Rekkefølgen er lagrekkefølgen, og elementene har ingen egen tilstand.
            // biome-ignore lint/suspicious/noArrayIndexKey: se over
            key={i}
            d={banetekst(e.steg)}
            fill={e.fyll ?? 'none'}
            stroke={e.strek?.farge}
            strokeWidth={e.strek?.tykkelse}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={e.dekkevne}
          />
        );
      case 'tekst':
        return (
          <text
            // biome-ignore lint/suspicious/noArrayIndexKey: se over
            key={i}
            x={e.x}
            y={e.y}
            fill={e.farge}
            opacity={e.dekkevne}
            fontFamily={skriftstabel(e.skrift.familie)}
            fontWeight={e.skrift.vekt}
            fontStyle={e.skrift.kursiv ? 'italic' : undefined}
            fontSize={e.skrift.storrelse}
            letterSpacing={e.skrift.sperring * e.skrift.storrelse || undefined}
            style={TEKSTSTIL}
          >
            {e.tekst}
          </text>
        );
      case 'bilde':
        if (!bilde) return null;
        return (
          <svg
            // biome-ignore lint/suspicious/noArrayIndexKey: se over
            key={i}
            aria-hidden="true"
            {...plass(e.maal)}
            viewBox={visningsrute(e.kilde)}
            preserveAspectRatio="none"
            opacity={e.dekkevne}
          >
            <image href={bilde.adresse} width={bilde.bredde} height={bilde.hoyde} />
          </svg>
        );
      case 'gruppe': {
        const { skala, dx, dy } = e.avbildning;
        const barn = <Tegning elementer={e.elementer} {...(bilde && { bilde })} />;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: se over
          <g key={i} transform={`translate(${dx} ${dy}) scale(${skala})`}>
            {e.klipp ? (
              <svg aria-hidden="true" {...plass(e.klipp)} viewBox={visningsrute(e.klipp)}>
                {barn}
              </svg>
            ) : (
              barn
            )}
          </g>
        );
      }
    }
    return null;
  });
}

const TEKSTSTIL = {
  whiteSpace: 'pre',
  fontVariantLigatures: 'none',
  textRendering: 'geometricPrecision',
} as const;

const plass = (r: Rekt) => ({ x: r.x, y: r.y, width: r.bredde, height: r.hoyde });
export const visningsrute = (r: Rekt) => `${r.x} ${r.y} ${r.bredde} ${r.hoyde}`;
const banetekst = (steg: readonly Banesteg[]) => steg.map((s) => s.join(' ')).join('');
