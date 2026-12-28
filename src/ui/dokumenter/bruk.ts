import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Dokumentfeil } from '../../dokument/les';
import { Arbeidsfilfeil } from '../../lagring/arbeidsfil';
import { Bildefeil } from '../../lagring/bildekilde';
import { Lagringsfeil } from '../../lagring/feil';
import type { Dokumentinfo } from '../../lagring/lager';
import { IkkeLagret, type Okt } from '../../lagring/okt';
import { AnnenFane, Innsettingsfeil } from '../../redigering/innsettingsfeil';
import { lastNed } from '../lastNed';

/** Må stå der arbeidsfilen kan lastes ned, før brukeren gjør det. */
export const OM_ARBEIDSFILEN =
  'Arbeidsfilen inneholder originalbildene, også det som er sladdet eller skåret bort.';

export const useOkt = (okt: Okt) => useSyncExternalStore(okt.lytt, okt.tilstand);

/** Feil appen selv har skrevet for brukeren. Andre er tekniske og hører ikke hjemme på skjermen. */
export function brukermelding(feil: unknown, ukjent = 'Noe gikk galt. Prøv igjen.'): string {
  if (feil instanceof Innsettingsfeil) return innsettingsmelding(feil);
  const kjente = [Lagringsfeil, Arbeidsfilfeil, Bildefeil, Dokumentfeil, AnnenFane];
  return kjente.some((type) => feil instanceof type) ? (feil as Error).message : ukjent;
}

const liste = new Intl.ListFormat('nb');

/** Hvilke filer som ikke ble satt inn, og hvorfor. Filer med samme grunn nevnes sammen. */
function innsettingsmelding({ avviste, antall }: Innsettingsfeil): string {
  const grupper = Map.groupBy(avviste, ({ grunn }) =>
    brukermelding(grunn, 'Bildet kunne ikke leses.'),
  );
  const deler = [...grupper].map(([forklaring, filer]) => {
    const navn = filer.flatMap(({ filnavn }) => (filnavn ? [`«${filnavn}»`] : []));
    return navn.length > 0 ? `${liste.format(navn)} ble ikke satt inn. ${forklaring}` : forklaring;
  });
  return avviste.length > 1
    ? `${avviste.length} av ${antall} filer kom ikke med. ${deler.join(' ')}`
    : deler.join(' ');
}

type Valg = { forkast: boolean };

export interface Handlinger {
  /** Det brukeren må få vite om den siste handlingen. */
  melding: string | null;
  /** Satt når et bytte ble stoppet fordi arbeidet ikke er lagret. Utfører byttet likevel. */
  forkast: (() => void) | null;
  lukk(): void;
  /** Pilfunksjon som aldri byttes ut, så den kan gis videre til deler utenfor React. */
  visFeil: (feil: unknown) => void;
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

  const visFeil = useCallback((feil: unknown) => settMelding(brukermelding(feil)), []);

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
          visFeil(feil);
        }
        return false;
      }
    },
    [lukk, visFeil],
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
      visFeil(feil);
      return false;
    }
  }, [okt, visFeil]);

  return { melding, forkast: stoppet?.utfor ?? null, lukk, visFeil, utfor, lastNedArbeidsfil };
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
