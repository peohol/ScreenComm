import { useEffect } from 'react';
import { visningstittel } from '../../dokument/tittel';
import type { Lagringsstatus, Okt } from '../../lagring/okt';
import { Ikon } from '../Ikon';
import { type Handlinger, useOkt } from './bruk';
import { Dokumentmeny } from './Dokumentmeny';
import './dokumenter.css';

const VISNING = {
  lagrer: { ikon: 'lagrer', tekst: 'Lagrer …' },
  lagret: { ikon: 'lagret', tekst: 'Lagret' },
  feil: { ikon: 'advarsel', tekst: 'Ikke lagret' },
} as const;

/** Dokumentmeny, tittel og lagringsstatus. Står først i verktøylinjen. */
export function Dokumentlinje({ okt, handlinger }: { okt: Okt; handlinger: Handlinger }) {
  const { tittel, status } = useOkt(okt);

  useEffect(() => {
    document.title = tittel.trim() ? `${tittel.trim()} – ScreenComm` : 'ScreenComm';
  }, [tittel]);

  useEffect(() => {
    // Alt lagres av seg selv, men vanen sitter i fingrene, og nettleserens «Lagre siden» er i veien.
    const lagre = (hendelse: KeyboardEvent) => {
      if (!(hendelse.ctrlKey || hendelse.metaKey) || hendelse.shiftKey || hendelse.altKey) return;
      if (hendelse.key.toLowerCase() !== 's') return;
      hendelse.preventDefault();
      void okt.provIgjen();
    };
    window.addEventListener('keydown', lagre);
    return () => window.removeEventListener('keydown', lagre);
  }, [okt]);

  return (
    <div className="dokumentlinje">
      <Dokumentmeny okt={okt} handlinger={handlinger} />
      <input
        className="tittel"
        aria-label="Tittel"
        placeholder={visningstittel(okt.aktivt())}
        maxLength={200}
        value={tittel}
        onChange={(hendelse) => okt.settTittel(hendelse.currentTarget.value)}
        onKeyDown={(hendelse) => hendelse.key === 'Enter' && hendelse.currentTarget.blur()}
      />
      <Status status={status} />
    </div>
  );
}

function Status({ status }: { status: Lagringsstatus }) {
  if (status.type === 'urort') return null;
  const { ikon, tekst } = VISNING[status.type];
  return (
    <span className="lagringsstatus" data-status={status.type} title={tekst}>
      <Ikon navn={ikon} liten />
      <span>{tekst}</span>
    </span>
  );
}
