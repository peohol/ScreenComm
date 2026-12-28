import { type SubmitEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './deling.css';
import { Delingsfeil, type Delingsgrunnlag, klargjorForDeling } from '../../deling/klargjoring';
import { lagPrompt } from '../../deling/prompt';
import { Etterlastingsfeil } from '../etterlast';
import { Ikon } from '../Ikon';
import { Knapp } from '../Knapp';
import type { Delingskilde } from './Eksportknapp';
import { Forhandsvisning } from './Forhandsvisning';
import { type Format, formater, type Handling, huskFormat, sisteFormat } from './formater';
import { Utelatt } from './Utelatt';
import { Utklippsfeil } from './utklipp';

/** `handling` er navnet på den det gjelder. Uten navn gjelder det forhåndsvisningen. */
type Tilstand =
  | { type: 'klar' }
  | { type: 'arbeider'; handling: string }
  | { type: 'ferdig'; handling: string; kvittering: string }
  | { type: 'feil'; handling?: string | undefined; melding: string; nyLasting: boolean };

const KJENTE_FEIL = [Delingsfeil, Etterlastingsfeil, Utklippsfeil];

const forklar = (feil: unknown, handling?: string): Tilstand => ({
  type: 'feil',
  handling,
  melding: KJENTE_FEIL.some((type) => feil instanceof type)
    ? (feil as Error).message
    : 'Noe gikk galt, og ingenting er delt. Prøv igjen.',
  nyLasting: feil instanceof Etterlastingsfeil && feil.krever === 'ny lasting',
});

/** Hva knappen heter og viser i hver tilstand. */
function utseende({ navn, ikon, underveis }: Handling, tilstand: Tilstand, erHoved: boolean) {
  const gjelder =
    tilstand.type !== 'klar' &&
    (tilstand.handling === navn || (erHoved && tilstand.handling === undefined));
  if (!gjelder) return { ikon, tekst: navn };
  switch (tilstand.type) {
    case 'arbeider':
      return { ikon: 'lagrer', tekst: underveis };
    case 'ferdig':
      return { ikon, tekst: `${navn} på nytt` };
    case 'feil':
      return {
        ikon: 'prov-igjen',
        tekst: tilstand.nyLasting ? 'Last siden på nytt' : 'Prøv igjen',
      };
  }
}

const antall = (n: number, en: string, flere: string) => (n === 1 ? `1 ${en}` : `${n} ${flere}`);

/**
 * Viser det som blir delt, og hva som ikke blir med. Forhåndsvisningen og filen lages av det samme
 * grunnlaget, så det brukeren ser, er det mottakeren får.
 */
export function Eksportvindu({
  dokument,
  hentOriginal,
  maaler,
  valgtIllustrasjon,
  lukk,
}: Delingskilde & { lukk: () => void }) {
  const vindu = useRef<HTMLDialogElement>(null);
  const hovedknapp = useRef<HTMLButtonElement>(null);
  const tekstfelt = useRef<HTMLTextAreaElement>(null);
  const [grunnlag, settGrunnlag] = useState<Delingsgrunnlag | null>(null);
  const [format, settFormat] = useState(sisteFormat);
  const [bildeId, settBildeId] = useState<string | null>(null);
  const [tilstand, settTilstand] = useState<Tilstand>({ type: 'klar' });
  /** Øker når brukeren ombestemmer seg. Da skal det ikke dukke opp en fil etterpå. */
  const omgang = useRef(0);
  const visFeil = useCallback((feil: unknown) => settTilstand(forklar(feil)), []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: grunnlaget lages én gang per åpning
  useEffect(() => {
    // Åpnes først, så et skrivefelt som har fokus, rekker å melde inn det siste som ble skrevet.
    if (!vindu.current?.open) vindu.current?.showModal();
    hovedknapp.current?.focus();
    try {
      const nytt = klargjorForDeling(dokument(), hentOriginal, maaler);
      const bilder = [...nytt.numre.bilder.keys()];
      const valgt = valgtIllustrasjon?.() ?? null;
      settGrunnlag(nytt);
      settBildeId(bilder.find((id) => id === valgt) ?? bilder[0] ?? null);
      if (bilder.length === 0 && format.id === 'png') settFormat(formater[0] as Format);
    } catch (feil) {
      visFeil(feil);
    }
  }, []);

  const prompt = useMemo(() => (grunnlag ? lagPrompt(grunnlag) : ''), [grunnlag]);
  const valg = grunnlag && { grunnlag, maaler, prompt, bildeId };
  const [hoved, ...andre] = valg ? format.handlinger(valg) : [];
  const arbeider = tilstand.type === 'arbeider';

  const nullstill = () => {
    omgang.current += 1;
    settTilstand({ type: 'klar' });
  };

  const utfor = async (handling: Handling | undefined) => {
    if (tilstand.type === 'feil' && tilstand.nyLasting) return location.reload();
    if (!handling || arbeider) return;
    const { navn } = handling;
    omgang.current += 1;
    const denne = omgang.current;
    settTilstand({ type: 'arbeider', handling: navn });
    try {
      const fullfor = await handling.utfor();
      if (denne !== omgang.current) return;
      settTilstand({ type: 'ferdig', handling: navn, kvittering: fullfor() });
      huskFormat(format);
    } catch (feil) {
      if (denne !== omgang.current) return;
      settTilstand(forklar(feil, navn));
      if (feil instanceof Utklippsfeil) {
        tekstfelt.current?.focus();
        tekstfelt.current?.select();
      }
    }
  };

  const sider = grunnlag?.ombryting.ark.length ?? 0;
  const bilder = grunnlag?.numre.bilder.size ?? 0;
  return (
    <dialog
      ref={vindu}
      className="eksport"
      aria-labelledby="eksport-tittel"
      onClose={() => {
        omgang.current += 1;
        lukk();
      }}
    >
      <header>
        <h2 id="eksport-tittel">Eksporter</h2>
        <p>
          {format.id === 'pdf'
            ? antall(sider, 'side', 'sider')
            : bilder > 0 && antall(bilder, 'bilde', 'bilder')}
        </p>
        <Knapp navn="Lukk" ikon="lukk" vedKlikk={() => vindu.current?.close()} />
      </header>
      <section
        key={format.id}
        className="eksport-visning"
        aria-label="Forhåndsvisning"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: må kunne rulles med tastaturet
        tabIndex={0}
      >
        {valg && (
          <Forhandsvisning
            {...{ ...valg, format, tekstfelt, visFeil }}
            velgBilde={(id) => {
              nullstill();
              settBildeId(id);
            }}
          />
        )}
      </section>
      {/* Et skjema gjør at Enter virker fra formatvalget også. */}
      <form
        onSubmit={(hendelse: SubmitEvent) => {
          hendelse.preventDefault();
          void utfor(hoved);
        }}
      >
        <Formatvalg
          valgt={format}
          utenBilder={!!grunnlag && bilder === 0}
          velg={(nytt) => {
            nullstill();
            settFormat(nytt);
          }}
        />
        <aside className="eksport-innhold">
          {grunnlag && <Utelatt utelatelser={grunnlag.utelatelser} />}
          <p>Teksten deles slik den står. Se gjennom innholdet før du sender det.</p>
        </aside>
        <div className="eksport-valg">
          <div role="status">
            {tilstand.type === 'ferdig' && (
              <p>
                <Ikon navn="hake" liten /> {tilstand.kvittering}
              </p>
            )}
          </div>
          {tilstand.type === 'feil' && (
            <p className="eksport-feil" role="alert">
              <Ikon navn="advarsel" liten /> {tilstand.melding}
            </p>
          )}
          {[hoved, ...andre].map((handling, i) => {
            const erHoved = i === 0;
            const { ikon, tekst } = handling
              ? utseende(handling, tilstand, erHoved)
              : { ikon: 'pdf', tekst: 'Klargjør …' };
            return (
              <button
                key={erHoved ? 'hoved' : handling?.navn}
                ref={erHoved ? hovedknapp : undefined}
                type={erHoved ? 'submit' : 'button'}
                className={erHoved ? 'hovedknapp' : 'sideknapp'}
                aria-disabled={arbeider}
                onClick={erHoved ? undefined : () => void utfor(handling)}
              >
                <Ikon navn={ikon} />
                {tekst}
              </button>
            );
          })}
        </div>
      </form>
    </dialog>
  );
}

function Formatvalg({
  valgt,
  utenBilder,
  velg,
}: {
  valgt: Format;
  utenBilder: boolean;
  velg: (format: Format) => void;
}) {
  return (
    <fieldset className="eksport-formater">
      <legend>Format</legend>
      {formater.map((format) => (
        <label key={format.id}>
          <input
            type="radio"
            name="format"
            checked={format.id === valgt.id}
            disabled={utenBilder && format.id === 'png'}
            onChange={() => velg(format)}
          />
          <Ikon navn={format.ikon} />
          <span>{format.navn}</span>
          <small>
            {utenBilder && format.id === 'png' ? 'Dokumentet har ingen bilder' : format.forklaring}
          </small>
        </label>
      ))}
    </fieldset>
  );
}
