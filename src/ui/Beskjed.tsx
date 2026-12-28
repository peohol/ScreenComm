import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { beskjed } from '../kommandoer/beskjed';

/** Kort svar på noe brukeren nettopp prøvde. Ligger nederst og tar ikke imot trykk. */
export function Beskjed() {
  const flate = useRef<HTMLDivElement>(null);
  const tekst = useSyncExternalStore(beskjed.lytt, beskjed.hent);
  useLayoutEffect(() => {
    const e = flate.current;
    if (!tekst || !e) return;
    // Åpnes for hver beskjed, så den legger seg over det som er åpnet i mellomtiden.
    e.showPopover();
    return () => e.hidePopover();
  }, [tekst]);
  return (
    <div ref={flate} className="beskjed" popover="manual" role="status">
      {tekst && <p>{tekst}</p>}
    </div>
  );
}
