import { useEffect, useRef } from 'react';
import type { Delingsgrunnlag } from '../../deling/klargjoring';
import { type Tegneflate, tegnFlate } from '../../deling/lerret';
import type { Tegneelement } from '../../gjengivelse/tegneelement';
import type { Tekstmaaler } from '../../gjengivelse/tekstmaal';

const tekstI = (elementer: readonly Tegneelement[]): string =>
  elementer
    .map((e) =>
      e.type === 'tekst' ? `${e.tekst} ` : e.type === 'gruppe' ? tekstI(e.elementer) : '',
    )
    .join('');

/**
 * Et ferdig ark eller bilde, i samme størrelse som på arket. Det tegnes når det nærmer seg
 * synsfeltet, så lange dokumenter åpnes raskt.
 */
export function Forhandsbilde({
  innhold,
  navn,
  grunnlag,
  maaler,
  visFeil,
}: {
  innhold: Tegneflate;
  navn: string;
  grunnlag: Delingsgrunnlag;
  maaler: Tekstmaaler;
  visFeil: (feil: unknown) => void;
}) {
  const lerret = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const flate = lerret.current;
    if (!flate) return;
    let aktiv = true;
    const vakt = new IntersectionObserver(
      ([syn]) => {
        if (!syn?.isIntersecting) return;
        vakt.disconnect();
        const skala = (flate.clientWidth * devicePixelRatio) / innhold.bredde;
        tegnFlate(innhold, skala, grunnlag, maaler)
          .then((bilde) => {
            if (!aktiv) return;
            flate.width = bilde.width;
            flate.height = bilde.height;
            flate.getContext('2d')?.drawImage(bilde, 0, 0);
            flate.dataset.tegnet = '';
          })
          .catch((feil) => aktiv && visFeil(feil));
      },
      { root: flate.closest('.eksport-visning'), rootMargin: '100% 0%' },
    );
    vakt.observe(flate);
    return () => {
      aktiv = false;
      vakt.disconnect();
    };
  }, [innhold, grunnlag, maaler, visFeil]);

  return (
    <canvas
      ref={lerret}
      role="img"
      aria-label={navn}
      style={{
        aspectRatio: `${innhold.bredde} / ${innhold.hoyde}`,
        inlineSize: `${innhold.bredde}pt`,
      }}
    >
      {tekstI(innhold.elementer)}
    </canvas>
  );
}
