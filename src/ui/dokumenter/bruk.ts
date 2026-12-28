import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Dokumentinfo } from '../../lagring/lager';
import { IkkeLagret, type Okt } from '../../lagring/okt';
import { lastNed } from '../lastNed';

export const useOkt = (okt: Okt) => useSyncExternalStore(okt.lytt, okt.tilstand);

type Valg = { forkast: boolean };

export interface Handlinger {
  /** Det brukeren må få vite om den siste handlingen. */
  melding: string | null;
  /** Satt når et bytte ble stoppet fordi arbeidet ikke er lagret. Utfører byttet likevel. */
  forkast: (() => void) | null;
  lukk(): void;
  /** Sant når handlingen lyktes. */
  utfor(handling: (valg?: Valg) => Promise<unknown>): Promise<boolean>;
  lastNedArbeidsfil(): Promise<boolean>;
}

/** Kjører dokumenthandlinger og samler det som går galt på ett sted. */
export function useHandlinger(okt: Okt): Handlinger {
  const [melding, settMelding] = useState<string | null>(null);
  const [stoppet, settStoppet] = useState<{ utfor: () => void } | null>(null);

  const lukk = useCallback(() => {
    settMelding(null);
    settStoppet(null);
  }, []);

  const utfor = useCallback<Handlinger['utfor']>(
    async (handling) => {
      lukk();
      try {
        await handling();
        return true;
      } catch (feil) {
        if (feil instanceof IkkeLagret) {
          settMelding('Dokumentet er ikke lagret. Last ned en arbeidsfil før du går videre.');
          settStoppet({ utfor: () => void utfor(() => handling({ forkast: true })) });
        } else {
          settMelding(feil instanceof Error ? feil.message : 'Noe gikk galt. Prøv igjen.');
        }
        return false;
      }
    },
    [lukk],
  );

  // Er dokumentet blitt lagret i mellomtiden, er det ikke lenger noe å forkaste.
  const erLagret = useOkt(okt).status.type === 'lagret';
  useEffect(() => {
    if (stoppet && erLagret) lukk();
  }, [stoppet, erLagret, lukk]);

  const lastNedArbeidsfil = useCallback(async () => {
    try {
      const { fil, navn } = await okt.lagArbeidsfil();
      lastNed(fil, navn);
      return true;
    } catch (feil) {
      settMelding(feil instanceof Error ? feil.message : 'Arbeidsfilen kunne ikke lages.');
      return false;
    }
  }, [okt]);

  return { melding, forkast: stoppet?.utfor ?? null, lukk, utfor, lastNedArbeidsfil };
}

/** Dokumentlisten holdes oppdatert så lenge `aktiv` er sann. Null til den er hentet. */
export function useDokumentliste(okt: Okt, aktiv: boolean): Dokumentinfo[] | null {
  const [liste, settListe] = useState<Dokumentinfo[] | null>(null);
  useEffect(() => {
    if (!aktiv) return;
    let gjelder = true;
    const hent = () =>
      okt.lager.liste().then(
        (ny) => gjelder && settListe(ny),
        () => gjelder && settListe([]),
      );
    void hent();
    const slutt = okt.lager.lytt(() => void hent());
    return () => {
      gjelder = false;
      slutt();
    };
  }, [okt, aktiv]);
  return liste;
}
