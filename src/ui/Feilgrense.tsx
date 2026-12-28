import { Component, type ReactNode, useEffect, useRef } from 'react';
import type { Okt } from '../lagring/okt';
import { OM_ARBEIDSFILEN, useHandlinger, useOkt } from './dokumenter/bruk';
import './app.css';
import './feilgrense.css';

/**
 * Uten denne blir siden blank når en del av grensesnittet stopper av en uventet feil. Økten lever
 * utenfor React, så arbeidet kan fortsatt lagres og lastes ned.
 */
export class Feilgrense extends Component<{ okt: Okt; children: ReactNode }, { stoppet: boolean }> {
  override state = { stoppet: false };

  static getDerivedStateFromError() {
    return { stoppet: true };
  }

  override componentDidCatch() {
    void this.props.okt.lagreNa();
  }

  override render() {
    return this.state.stoppet ? <Stoppet okt={this.props.okt} /> : this.props.children;
  }
}

/** Har så få avhengigheter som mulig, så den ikke stopper av den samme feilen. */
function Stoppet({ okt }: { okt: Okt }) {
  const { status } = useOkt(okt);
  const { melding, utfor, lastNedArbeidsfil } = useHandlinger(okt);
  const overskrift = useRef<HTMLHeadingElement>(null);
  useEffect(() => overskrift.current?.focus(), []);

  // Er noe ulagret likevel, spør nettleseren før siden forlates.
  const lastPaNytt = async () => {
    await okt.lagreNa();
    location.reload();
  };
  const tomtArk = async () => {
    if (await utfor((valg) => okt.nytt(valg))) location.reload();
  };

  const ulagret = status.type === 'feil' && !okt.altErLagret;
  const lastNed = (
    <button
      type="button"
      className={ulagret ? 'hovedknapp' : 'sideknapp'}
      onClick={() => void lastNedArbeidsfil()}
    >
      Last ned arbeidsfil
    </button>
  );

  return (
    <main className="stoppet">
      <h1 ref={overskrift} tabIndex={-1}>
        Noe gikk galt
      </h1>
      <p role="status">{lagringstekst(okt)}</p>
      {melding && <p role="alert">{melding}</p>}
      <div className="stoppetvalg">
        {ulagret && lastNed}
        <button
          type="button"
          className={ulagret ? 'sideknapp' : 'hovedknapp'}
          onClick={() => void lastPaNytt()}
        >
          Last siden på nytt
        </button>
        {!ulagret && lastNed}
        {status.type === 'lagret' && (
          <button type="button" className="sideknapp" onClick={() => void tomtArk()}>
            Åpne et tomt ark
          </button>
        )}
      </div>
      <small>
        {status.type === 'lagret' &&
          'Skjer det samme igjen, kan du åpne et tomt ark. Dokumentet ligger fortsatt i listen. '}
        {OM_ARBEIDSFILEN}
      </small>
    </main>
  );
}

function lagringstekst(okt: Okt): string {
  const { status } = okt.tilstand();
  if (status.type === 'lagret') return 'ScreenComm stoppet, men arbeidet ditt er lagret.';
  if (okt.altErLagret) return 'ScreenComm stoppet. Ingen endringer er gått tapt.';
  if (status.type !== 'feil') return 'ScreenComm stoppet. Lagrer arbeidet ditt …';
  return `ScreenComm stoppet, og det siste du gjorde, er ikke lagret. ${status.feil.message}`;
}
