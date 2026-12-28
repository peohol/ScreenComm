import { useSyncExternalStore } from 'react';
import { beskjed } from '../kommandoer/beskjed';

/** Kort svar på noe brukeren nettopp prøvde. Ligger nederst og tar ikke imot trykk. */
export function Beskjed() {
  const tekst = useSyncExternalStore(beskjed.lytt, beskjed.hent);
  return (
    <div className="beskjed" role="status">
      {tekst && <p>{tekst}</p>}
    </div>
  );
}
