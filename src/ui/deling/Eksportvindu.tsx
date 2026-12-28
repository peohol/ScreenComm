import { useCallback, useEffect, useRef, useState } from 'react';
import './deling.css';
import { Delingsfeil, type Delingsgrunnlag, klargjorForDeling } from '../../deling/klargjoring';
import { filnavn, visningstittel } from '../../dokument/tittel';
import { Etterlastingsfeil } from '../etterlast';
import { Ikon } from '../Ikon';
import { lastNed } from '../lastNed';
import { Arkbilde } from './Arkbilde';
import type { Delingskilde } from './Eksportknapp';
import { pdf } from './pdf';
import { Utelatt } from './Utelatt';

type Tilstand =
  | { type: 'klar' }
  | { type: 'arbeider' }
  | { type: 'ferdig'; navn: string }
  | { type: 'feil'; melding: string };

const forklar = (feil: unknown): Tilstand => ({
  type: 'feil',
  melding:
    feil instanceof Delingsfeil || feil instanceof Etterlastingsfeil
      ? feil.message
      : 'Noe gikk galt, og ingenting er delt. Prøv igjen.',
});

/**
 * Viser arkene slik de blir delt, og hva som ikke blir med. Forhåndsvisningen og filen lages av
 * det samme grunnlaget, så det brukeren ser, er det mottakeren får.
 */
export function Eksportvindu({
  dokument,
  hentOriginal,
  maaler,
  lukk,
}: Delingskilde & { lukk: () => void }) {
  const vindu = useRef<HTMLDialogElement>(null);
  const hovedknapp = useRef<HTMLButtonElement>(null);
  const [grunnlag, settGrunnlag] = useState<Delingsgrunnlag | null>(null);
  const [tilstand, settTilstand] = useState<Tilstand>({ type: 'klar' });
  const visFeil = useCallback((feil: unknown) => settTilstand(forklar(feil)), []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: grunnlaget lages én gang per åpning
  useEffect(() => {
    // Åpnes først, så et skrivefelt som har fokus, rekker å melde inn det siste som ble skrevet.
    if (!vindu.current?.open) vindu.current?.showModal();
    hovedknapp.current?.focus();
    try {
      settGrunnlag(klargjorForDeling(dokument(), hentOriginal, maaler));
    } catch (feil) {
      visFeil(feil);
    }
  }, []);

  const lastNedPdf = async () => {
    if (!grunnlag || tilstand.type === 'arbeider') return;
    settTilstand({ type: 'arbeider' });
    try {
      const { lagPdf } = await pdf.bruk();
      const data = await lagPdf(grunnlag, maaler);
      // Lukket underveis betyr avbrutt. Da skal det ikke dukke opp en fil etterpå.
      if (!vindu.current?.open) return;
      const navn = filnavn(visningstittel(grunnlag.dokument), 'pdf');
      lastNed(new Blob([new Uint8Array(data)], { type: 'application/pdf' }), navn);
      settTilstand({ type: 'ferdig', navn });
    } catch (feil) {
      visFeil(feil);
    }
  };

  const ark = grunnlag?.ombryting.ark ?? [];
  const arbeider = tilstand.type === 'arbeider';
  return (
    <dialog ref={vindu} className="eksport" aria-labelledby="eksport-tittel" onClose={lukk}>
      <header>
        <h2 id="eksport-tittel">Eksporter</h2>
        <p>{ark.length === 1 ? '1 side' : `${ark.length} sider`}</p>
        <button
          type="button"
          className="knapp"
          aria-label="Lukk"
          title="Lukk"
          onClick={() => vindu.current?.close()}
        >
          <Ikon navn="lukk" />
        </button>
      </header>
      <section
        className="eksport-ark"
        aria-label="Forhåndsvisning"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: må kunne rulles med tastaturet
        tabIndex={0}
      >
        {grunnlag &&
          ark.map((a, i) => (
            <Arkbilde
              key={`${a.start.blokk}-${a.start.kommentarId}-${a.start.tegn}`}
              ark={a}
              navn={`Side ${i + 1} av ${ark.length}`}
              {...{ grunnlag, maaler, visFeil }}
            />
          ))}
      </section>
      <aside>
        <div className="eksport-innhold">
          {grunnlag && <Utelatt utelatelser={grunnlag.utelatelser} />}
          <p>Teksten deles slik den står. Se gjennom sidene før du sender dem.</p>
        </div>
        <div className="eksport-valg">
          <div role="status">
            {tilstand.type === 'ferdig' && (
              <p>
                <Ikon navn="hake" liten /> Nettleseren laster ned «{tilstand.navn}».
              </p>
            )}
          </div>
          {tilstand.type === 'feil' && (
            <p className="eksport-feil" role="alert">
              <Ikon navn="advarsel" liten /> {tilstand.melding}
            </p>
          )}
          <button
            ref={hovedknapp}
            type="button"
            className="hovedknapp"
            aria-disabled={arbeider}
            onClick={() => void lastNedPdf()}
          >
            <Ikon navn={arbeider ? 'lagrer' : tilstand.type === 'feil' ? 'prov-igjen' : 'pdf'} />
            {arbeider
              ? 'Lager PDF …'
              : tilstand.type === 'feil'
                ? 'Prøv igjen'
                : tilstand.type === 'ferdig'
                  ? 'Last ned PDF på nytt'
                  : 'Last ned PDF'}
          </button>
        </div>
      </aside>
    </dialog>
  );
}
