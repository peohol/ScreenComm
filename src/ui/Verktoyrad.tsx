import {
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { Kommando } from '../kommandoer/kommando';
import type { Redaktor } from '../redigering/redaktor';
import { Kommandoknapp } from './Knapp';
import { fraKommando, type Menygruppe, Menyknapp } from './Meny';

export interface Verktoy {
  id: string;
  /** Verktøy med samme gruppe står sammen. Det er luft og en tynn strek mellom gruppene. */
  gruppe: string;
  /** Lavest tall blir stående lengst når det er trangt. */
  viktighet: number;
  /** Bredden utover en vanlig ikonknapp, i piksler. */
  ekstra?: number;
  knapp: ReactNode;
  /** Det samme i «Mer»-menyen, når knappen ikke får plass. */
  mer: () => Menygruppe;
}

/** En handling fra registeret som vanlig ikonknapp. */
export const enkeltverktoy = (
  kommando: Kommando,
  redaktor: Redaktor,
  gruppe: string,
  viktighet: number,
): Verktoy => ({
  id: kommando.id,
  gruppe,
  viktighet,
  knapp: <Kommandoknapp kommando={kommando} redaktor={redaktor} />,
  mer: () => [fraKommando(kommando, redaktor)],
});

const LUFT = 2;
const SKILLE = 13;

/** Verktøyene det er plass til. Kommer ikke alle med, er plassen til «Mer» trukket fra. */
export function faarPlass(
  verktoy: readonly Pick<Verktoy, 'id' | 'gruppe' | 'viktighet' | 'ekstra'>[],
  plass: number,
  knapp: number,
): ReadonlySet<string> {
  const bredde = (med: typeof verktoy) =>
    med.reduce(
      (sum, v, i) =>
        sum +
        knapp +
        (v.ekstra ?? 0) +
        (i === 0 ? 0 : v.gruppe === med[i - 1]?.gruppe ? LUFT : SKILLE),
      0,
    );
  const ider = (med: typeof verktoy) => new Set(med.map((v) => v.id));
  if (bredde(verktoy) <= plass) return ider(verktoy);
  let med = [...verktoy];
  for (const { id } of verktoy.toSorted((a, b) => b.viktighet - a.viktighet)) {
    med = med.filter((v) => v.id !== id);
    if (bredde(med) + SKILLE + knapp <= plass) break;
  }
  return ider(med);
}

/** Én rad med verktøy som tilpasser seg bredden. Det som ikke får plass, ligger i «Mer». */
export function Verktoyrad({ navn, verktoy }: { navn: string; verktoy: readonly Verktoy[] }) {
  const rad = useRef<HTMLDivElement>(null);
  const [{ plass, knapp }, settMaal] = useState({ plass: 0, knapp: 32 });

  useLayoutEffect(() => {
    const e = rad.current;
    if (!e) return;
    const maal = () => {
      const { paddingLeft, paddingRight } = getComputedStyle(e);
      settMaal({
        plass: e.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight),
        knapp: e.querySelector<HTMLElement>('.knapp:not(.bred)')?.offsetWidth ?? 32,
      });
    };
    maal();
    const vakt = new ResizeObserver(maal);
    vakt.observe(e);
    return () => vakt.disconnect();
  }, []);

  const synlige = faarPlass(verktoy, plass, knapp);
  const vist = verktoy.filter((v) => synlige.has(v.id));
  const resten = verktoy.filter((v) => !synlige.has(v.id));
  useEttTabstopp(rad);

  return (
    <div
      ref={rad}
      className="verktoyrad"
      role="toolbar"
      aria-label={navn}
      onKeyDown={flyttMedPiler}
      onFocus={({ currentTarget, target }) => settTabstopp(currentTarget, target)}
    >
      {vist.map((v, i) => (
        <Fragment key={v.id}>
          {i > 0 && v.gruppe !== vist[i - 1]?.gruppe && <span className="skille" />}
          {v.knapp}
        </Fragment>
      ))}
      {resten.length > 0 && (
        <>
          <span className="skille" />
          <Menyknapp
            navn="Mer"
            ikon="mer"
            grupper={() => {
              const grupper: Menygruppe[] = [];
              let forrige: string | null = null;
              for (const v of resten) {
                const valg = v.mer();
                const siste = grupper.at(-1);
                if (Array.isArray(valg) && Array.isArray(siste) && forrige === v.gruppe) {
                  grupper[grupper.length - 1] = [...siste, ...valg];
                } else {
                  grupper.push(valg);
                }
                forrige = v.gruppe;
              }
              return grupper;
            }}
          />
        </>
      )}
    </div>
  );
}

const knapper = (rad: HTMLElement) => [
  ...rad.querySelectorAll<HTMLElement>(':scope > button, :scope > .delt > button'),
];

function settTabstopp(rad: HTMLElement, valgt: Element) {
  const alle = knapper(rad);
  if (!alle.includes(valgt as HTMLElement)) return;
  for (const knapp of alle) knapp.tabIndex = knapp === valgt ? 0 : -1;
}

/** Hele raden er ett stopp for Tab. Piltastene går mellom knappene. */
function useEttTabstopp(rad: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!rad.current) return;
    const alle = knapper(rad.current);
    const forste = alle.find((k) => k.getAttribute('tabindex') === '0') ?? alle[0];
    if (forste) settTabstopp(rad.current, forste);
  });
}

function flyttMedPiler(hendelse: KeyboardEvent<HTMLElement>) {
  const alle = knapper(hendelse.currentTarget);
  const her = alle.indexOf(hendelse.target as HTMLElement);
  if (her < 0) return;
  const til = {
    ArrowRight: (her + 1) % alle.length,
    ArrowLeft: her - 1,
    Home: 0,
    End: -1,
  }[hendelse.key];
  if (til === undefined) return;
  hendelse.preventDefault();
  alle.at(til)?.focus();
}
