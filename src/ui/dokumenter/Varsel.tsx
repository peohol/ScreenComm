import type { ReactNode } from 'react';
import type { Okt } from '../../lagring/okt';
import { Ikon } from '../Ikon';
import { type Handlinger, useOkt } from './bruk';

/**
 * Det brukeren må vite for ikke å miste arbeid. Ligger i flyten under verktøylinjen, så det aldri
 * dekker arket. Vises bare når noe er galt.
 */
export function Varsel({ okt, handlinger }: { okt: Okt; handlinger: Handlinger }) {
  const { id, status, manglendeBilder, iPapirkurv, oppstartsfeil } = useOkt(okt);
  /** Må stå der arbeidsfilen kan lastes ned, før brukeren gjør det. */
  const omFilen = 'Filen inneholder originalbildene, også det som er sladdet eller skåret bort.';
  const lastNed = (
    <button type="button" onClick={() => void handlinger.lastNedArbeidsfil()}>
      Last ned arbeidsfil
    </button>
  );
  const lukk = (
    <button type="button" className="knapp" aria-label="Lukk" onClick={handlinger.lukk}>
      <Ikon navn="lukk" liten />
    </button>
  );

  if (handlinger.forkast) {
    return (
      <Rad tekst={`${handlinger.melding} ${omFilen}`}>
        {lastNed}
        <button type="button" onClick={handlinger.forkast}>
          Forkast og gå videre
        </button>
        {lukk}
      </Rad>
    );
  }
  if (handlinger.melding) return <Rad tekst={handlinger.melding}>{lukk}</Rad>;
  if (status.type === 'feil') {
    const { arsak, message } = status.feil;
    if (arsak === 'konflikt') {
      return (
        <Rad tekst={`${message} Det du har skrevet her, er ikke lagret.`}>
          <button type="button" onClick={() => void handlinger.utfor(() => okt.beholdBegge())}>
            Behold begge
          </button>
          <button type="button" onClick={() => void handlinger.utfor(() => okt.brukDenAndre())}>
            Forkast det som står her
          </button>
        </Rad>
      );
    }
    const kanLastesNed = arsak !== 'ugyldig';
    return (
      <Rad tekst={kanLastesNed ? `${message} ${omFilen}` : message}>
        {kanLastesNed && lastNed}
        <button type="button" onClick={() => void okt.provIgjen()}>
          {arsak === 'slettet' ? 'Lagre på nytt' : 'Prøv igjen'}
        </button>
      </Rad>
    );
  }
  if (iPapirkurv) {
    return (
      <Rad tekst="Dokumentet er lagt i papirkurven i en annen fane.">
        <button type="button" onClick={() => void handlinger.utfor(() => okt.gjenopprett(id))}>
          Gjenopprett
        </button>
      </Rad>
    );
  }
  if (manglendeBilder > 0) {
    return <Rad tekst="Et eller flere bilder i dokumentet finnes ikke lenger i nettleseren." />;
  }
  return oppstartsfeil ? <Rad tekst={`Det forrige dokumentet: ${oppstartsfeil}`} /> : null;
}

function Rad({ tekst, children }: { tekst: string | null; children?: ReactNode }) {
  return (
    <div className="varsel" role="alert">
      <Ikon navn="advarsel" />
      <p>{tekst}</p>
      {children && <div className="varselvalg">{children}</div>}
    </div>
  );
}
