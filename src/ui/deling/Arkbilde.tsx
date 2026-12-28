import { useEffect, useRef } from 'react';
import type { Delingsgrunnlag } from '../../deling/klargjoring';
import { tegnArk } from '../../deling/lerret';
import type { Ark } from '../../gjengivelse/ombryting';
import type { Tegneelement } from '../../gjengivelse/tegneelement';
import type { Tekstmaaler } from '../../gjengivelse/tekstmaal';

const tekstI = (elementer: readonly Tegneelement[]): string =>
  elementer
    .map((e) =>
      e.type === 'tekst' ? `${e.tekst} ` : e.type === 'gruppe' ? tekstI(e.elementer) : '',
    )
    .join('');

/** Ett ferdig ark. Det tegnes når det nærmer seg synsfeltet, så lange dokumenter åpnes raskt. */
export function Arkbilde({
  ark,
  navn,
  grunnlag,
  maaler,
  visFeil,
}: {
  ark: Ark;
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
        const skala = (flate.clientWidth * devicePixelRatio) / ark.bredde;
        tegnArk(ark, skala, grunnlag, maaler)
          .then((bilde) => {
            if (!aktiv) return;
            flate.width = bilde.width;
            flate.height = bilde.height;
            flate.getContext('2d')?.drawImage(bilde, 0, 0);
            flate.dataset.tegnet = '';
          })
          .catch((feil) => aktiv && visFeil(feil));
      },
      { root: flate.parentElement, rootMargin: '100% 0%' },
    );
    vakt.observe(flate);
    return () => {
      aktiv = false;
      vakt.disconnect();
    };
  }, [ark, grunnlag, maaler, visFeil]);

  return (
    <canvas
      ref={lerret}
      role="img"
      aria-label={navn}
      style={{ aspectRatio: `${ark.bredde} / ${ark.hoyde}`, inlineSize: `${ark.bredde}pt` }}
    >
      {tekstI(ark.elementer)}
    </canvas>
  );
}
