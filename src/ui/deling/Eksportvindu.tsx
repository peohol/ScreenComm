import { useCallback, useEffect, useRef, useState } from 'react';
import './deling.css';
import { Delingsfeil, type Delingsgrunnlag, klargjorForDeling } from '../../deling/klargjoring';
import { filnavn, visningstittel } from '../../dokument/tittel';
import { Etterlastingsfeil } from '../etterlast';
import { Ikon } from '../Ikon';
import { Knapp } from '../Knapp';
import { lastNed } from '../lastNed';
import { Arkbilde } from './Arkbilde';
import type { Delingskilde } from './Eksportknapp';
import { pdf } from './pdf';
import { Utelatt } from './Utelatt';

type Tilstand =
  | { type: 'klar' }
  | { type: 'arbeider' }
  | { type: 'ferdig'; navn: string }
  | { type: 'feil'; melding: string; nyLasting: boolean };

const forklar = (feil: unknown): Tilstand => ({
  type: 'feil',
  melding:
    feil instanceof Delingsfeil || feil instanceof Etterlastingsfeil
      ? feil.message
      : 'Noe gikk galt, og ingenting er delt. Prøv igjen.',
  nyLasting: feil instanceof Etterlastingsfeil && feil.krever === 'ny lasting',
});

/** Hva hovedknappen heter og viser i hver tilstand. */
function knapp(tilstand: Tilstand): { ikon: string; tekst: string } {
  switch (tilstand.type) {
    case 'klar':
      return { ikon: 'pdf', tekst: 'Last ned PDF' };
    case 'arbeider':
      return { ikon: 'lagrer', tekst: 'Lager PDF …' };
    case 'ferdig':
      return { ikon: 'pdf', tekst: 'Last ned PDF på nytt' };
    case 'feil':
      return {
        ikon: 'prov-igjen',
        tekst: tilstand.nyLasting ? 'Last siden på nytt' : 'Prøv igjen',
      };
  }
}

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
  const maaLastePaaNytt = tilstand.type === 'feil' && tilstand.nyLasting;
  const { ikon, tekst } = knapp(tilstand);
  return (
    <dialog ref={vindu} className="eksport" aria-labelledby="eksport-tittel" onClose={lukk}>
      <header>
        <h2 id="eksport-tittel">Eksporter</h2>
        <p>{ark.length === 1 ? '1 side' : `${ark.length} sider`}</p>
        <Knapp navn="Lukk" ikon="lukk" vedKlikk={() => vindu.current?.close()} />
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
            aria-disabled={tilstand.type === 'arbeider'}
            onClick={() => (maaLastePaaNytt ? location.reload() : void lastNedPdf())}
          >
            <Ikon navn={ikon} />
            {tekst}
          </button>
        </div>
      </aside>
    </dialog>
  );
}
