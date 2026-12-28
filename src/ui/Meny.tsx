import {
  type ComponentProps,
  isValidElement,
  type KeyboardEvent,
  type ReactElement,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { type Kommando, synligSnarvei } from '../kommandoer/kommando';
import { ariaSnarvei, visSnarvei } from '../kommandoer/snarvei';
import type { Redaktor } from '../redigering/redaktor';
import { Ikon } from './Ikon';
import { Knapp } from './Knapp';
import { Sprettflate, type Sprettflateegenskaper } from './Sprettflate';

export interface Menyvalg {
  id: string;
  navn: string;
  ikon?: string | undefined;
  snarvei?: string | undefined;
  skriv?: string | undefined;
  /** Satt for valg som kan slås av og på, eller der ett av flere gjelder. */
  paa?: boolean | undefined;
  av?: boolean | undefined;
  fare?: boolean | undefined;
  velg: () => void;
}

/** Vanlige valg, eller eget innhold. I eget innhold er alt med role="menuitem…" valg i menyen. */
export type Menygruppe = readonly Menyvalg[] | ReactElement;

export const fraKommando = (kommando: Kommando, redaktor: Redaktor): Menyvalg => ({
  id: kommando.id,
  navn: kommando.navn,
  ikon: kommando.ikon,
  snarvei: synligSnarvei(kommando),
  skriv: kommando.skriv,
  fare: kommando.fare,
  paa: kommando.erPaa?.(redaktor.tilstand),
  av: !redaktor.kan(kommando.utfor),
  velg: () => redaktor.utfor(kommando.utfor),
});

const VALG = '[role^="menuitem"]';

/**
 * Den ene menyen i appen: fra knapper, ved høyreklikk og som ark på smal skjerm. Åpnes den med
 * peker, blir fokus i dokumentet, og piltastene går inn i menyen.
 */
export function Meny({
  grupper,
  fokuser = false,
  ...flate
}: Omit<Sprettflateegenskaper, 'rolle'> & {
  grupper: readonly Menygruppe[];
  /** Går rett til første valg, når menyen er åpnet med tastatur. */
  fokuser?: boolean;
}) {
  const { vedLukk } = flate;
  const innhold = useRef<HTMLDivElement>(null);
  const lukk = useEffectEvent(vedLukk);

  useEffect(() => {
    const valg = () => [...(innhold.current?.querySelectorAll<HTMLElement>(VALG) ?? [])];
    if (fokuser) valg()[0]?.focus();
    const vedTast = (hendelse: globalThis.KeyboardEvent) => {
      if (innhold.current?.contains(document.activeElement)) return;
      const { key } = hendelse;
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        hendelse.preventDefault();
        hendelse.stopPropagation();
        valg()
          .at(key === 'ArrowDown' ? 0 : -1)
          ?.focus();
      } else if (!/^(Shift|Control|Alt|Meta|Escape)$/.test(key)) {
        // Brukeren skriver videre i dokumentet.
        lukk();
      }
    };
    window.addEventListener('keydown', vedTast, true);
    return () => window.removeEventListener('keydown', vedTast, true);
  }, [fokuser]);

  const vedTast = (hendelse: KeyboardEvent) => {
    const valg = [...hendelse.currentTarget.querySelectorAll<HTMLElement>(VALG)];
    const her = valg.indexOf(document.activeElement as HTMLElement);
    const steg = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[hendelse.key];
    if (steg) valg.at((her + steg) % valg.length)?.focus();
    else if (hendelse.key === 'Home') valg[0]?.focus();
    else if (hendelse.key === 'End') valg.at(-1)?.focus();
    else if (hendelse.key === 'Tab') vedLukk();
    else return;
    hendelse.preventDefault();
  };

  return (
    <Sprettflate {...flate} rolle="menu">
      {/* biome-ignore lint/a11y/noStaticElementInteractions: hendelser fra valgene inni */}
      <div
        ref={innhold}
        className="menygrupper"
        // Beholder markøren og utvalget i dokumentet, og tastaturet oppe på mobil.
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        onKeyDown={vedTast}
        onClick={({ target }) => {
          const valg = target instanceof Element && target.closest(VALG);
          if (valg && valg.ariaDisabled !== 'true') vedLukk();
        }}
      >
        {grupper.map((gruppe, i) =>
          isValidElement(gruppe) ? (
            <div key={gruppe.key ?? i} className="menygruppe">
              {gruppe}
            </div>
          ) : (
            (gruppe as readonly Menyvalg[]).length > 0 && (
              <div key={(gruppe as readonly Menyvalg[])[0]?.id} className="menygruppe">
                {(gruppe as readonly Menyvalg[]).map((valg) => (
                  <Valg key={valg.id} {...valg} />
                ))}
              </div>
            )
          ),
        )}
      </div>
    </Sprettflate>
  );
}

function Valg({ navn, ikon, snarvei, skriv, paa, av, fare, velg }: Menyvalg) {
  return (
    <button
      type="button"
      className="menyvalg"
      {...(paa === undefined
        ? { role: 'menuitem' }
        : { role: 'menuitemcheckbox', 'aria-checked': paa })}
      aria-disabled={av || undefined}
      aria-keyshortcuts={snarvei && ariaSnarvei(snarvei)}
      data-fare={fare || undefined}
      tabIndex={-1}
      onClick={() => !av && velg()}
    >
      {ikon && <Ikon navn={ikon} />}
      <span className="menynavn">{navn}</span>
      {(snarvei || skriv) && (
        <span className="snarvei" aria-hidden="true">
          {snarvei ? visSnarvei(snarvei) : skriv}
        </span>
      )}
    </button>
  );
}

/** Knapp som åpner en meny. Innholdet regnes ut først når den er åpen. */
export function Menyknapp({
  grupper,
  ...knapp
}: Omit<ComponentProps<typeof Knapp>, 'vedKlikk'> & { grupper: () => readonly Menygruppe[] }) {
  const [apen, settApen] = useState<{ anker: HTMLElement; tastatur: boolean } | null>(null);
  return (
    <>
      <Knapp
        {...knapp}
        aria-haspopup="menu"
        aria-expanded={!!apen}
        vedKlikk={({ currentTarget: anker, detail }) =>
          settApen(apen ? null : { anker, tastatur: detail === 0 })
        }
      />
      {apen && (
        <Meny
          anker={apen.anker}
          navn={knapp.navn}
          fokuser={apen.tastatur}
          grupper={grupper()}
          vedLukk={() => settApen(null)}
        />
      )}
    </>
  );
}
