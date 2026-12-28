import { useId, useRef, useState } from 'react';
import { Lagringsfeil } from '../../lagring/feil';
import type { Dokumentinfo } from '../../lagring/lager';
import type { Okt } from '../../lagring/okt';
import { Ikon } from '../Ikon';
import { type Handlinger, useDokumentliste, useOkt } from './bruk';

const klokkeslett = new Intl.DateTimeFormat('nb', { hour: '2-digit', minute: '2-digit' });
const dato = new Intl.DateTimeFormat('nb', { day: 'numeric', month: 'short' });
const datoMedAr = new Intl.DateTimeFormat('nb', { dateStyle: 'medium' });

function narEndret(tidspunkt: string, na = new Date()): string {
  const tid = new Date(tidspunkt);
  if (tid.toDateString() === na.toDateString()) return klokkeslett.format(tid);
  return (tid.getFullYear() === na.getFullYear() ? dato : datoMedAr).format(tid);
}

/** Alt som gjelder hele dokumenter: nytt, åpne, arbeidsfil og papirkurv. */
export function Dokumentmeny({ okt, handlinger }: { okt: Okt; handlinger: Handlinger }) {
  const id = useId();
  const knapp = useRef<HTMLButtonElement>(null);
  const flate = useRef<HTMLDivElement>(null);
  const filvelger = useRef<HTMLInputElement>(null);
  const [apen, settApen] = useState(false);
  /** Papirkurven trenger plass. Når det er fullt, må sletting være for godt. */
  const [ikkePlassTil, settIkkePlassTil] = useState<string | null>(null);
  const { utfor } = handlinger;

  const lukk = () => flate.current?.hidePopover();
  const slett = async (dokument: string, valg?: { forkast: boolean }) => {
    try {
      await okt.slett(dokument, valg);
    } catch (feil) {
      if (!(feil instanceof Lagringsfeil && feil.arsak === 'full')) throw feil;
      settIkkePlassTil(dokument);
      // Kommer valget fra varselet, er menyen lukket.
      if (!flate.current?.matches(':popover-open')) flate.current?.showPopover();
    }
  };
  /** Menyen lukkes straks. Går noe galt, står det i varselet under verktøylinjen. */
  const ogLukk = (handling: Parameters<Handlinger['utfor']>[0]) => () => {
    lukk();
    void utfor(handling);
  };

  return (
    <>
      <button
        ref={knapp}
        type="button"
        className="knapp"
        popoverTarget={id}
        aria-label="Dokumenter"
        title="Dokumenter"
        aria-expanded={apen}
      >
        <Ikon navn="dokumenter" />
      </button>
      <div
        ref={flate}
        id={id}
        popover="auto"
        role="dialog"
        aria-label="Dokumenter"
        className="dokumentmeny"
        onBeforeToggle={(hendelse) => {
          const kant = knapp.current?.getBoundingClientRect();
          if (hendelse.newState !== 'open' || !kant) return;
          hendelse.currentTarget.style.setProperty('--topp', `${kant.bottom}px`);
          hendelse.currentTarget.style.setProperty('--venstre', `${kant.left}px`);
        }}
        onToggle={(hendelse) => {
          settApen(hendelse.newState === 'open');
          if (hendelse.newState === 'closed') settIkkePlassTil(null);
        }}
      >
        <button
          type="button"
          className="menyvalg"
          // biome-ignore lint/a11y/noAutofocus: første valg i en meny brukeren nettopp åpnet
          autoFocus
          onClick={ogLukk((valg) => okt.nytt(valg))}
        >
          <Ikon navn="nytt-dokument" />
          Nytt dokument
        </button>
        <button type="button" className="menyvalg" onClick={() => filvelger.current?.click()}>
          <Ikon navn="importer" />
          Åpne arbeidsfil
        </button>
        <button
          type="button"
          className="menyvalg"
          onClick={() => {
            lukk();
            void handlinger.lastNedArbeidsfil();
          }}
        >
          <Ikon navn="lagre-arbeidsfil" />
          <span>
            Lagre arbeidsfil
            <small>
              Kan redigeres videre. Inneholder originalbildene, også det som er sladdet eller skåret
              bort.
            </small>
          </span>
        </button>
        <input
          ref={filvelger}
          type="file"
          hidden
          aria-label="Velg arbeidsfil"
          // Mobiler kjenner ikke filtypen og ville gjort filene uvalgbare.
          accept={matchMedia('(pointer: fine)').matches ? '.screencomm' : undefined}
          onChange={(hendelse) => {
            const fil = hendelse.currentTarget.files?.[0];
            hendelse.currentTarget.value = '';
            lukk();
            if (fil) void utfor((valg) => okt.importer(fil, valg));
          }}
        />
        {apen && (
          <Dokumentliste
            okt={okt}
            handlinger={handlinger}
            lukk={lukk}
            slett={slett}
            ikkePlassTil={ikkePlassTil}
          />
        )}
      </div>
    </>
  );
}

interface Listeegenskaper {
  okt: Okt;
  handlinger: Handlinger;
  lukk: () => void;
  slett: (id: string, valg?: { forkast: boolean }) => Promise<void>;
  ikkePlassTil: string | null;
}

function Dokumentliste({ okt, handlinger, lukk, slett, ikkePlassTil }: Listeegenskaper) {
  const { id: apentId } = useOkt(okt);
  const alle = useDokumentliste(okt, true);
  const [nettoppSlettet, settNettoppSlettet] = useState<string | null>(null);
  if (!alle) return null;
  const papirkurv = alle.filter((d) => d.slettet && d.id !== nettoppSlettet);
  // Det nettopp slettede blir stående på plassen sin, slik at det er lett å angre.
  const dokumenter = alle.filter((d) => !d.slettet || d.id === nettoppSlettet);

  return (
    <>
      {dokumenter.length > 0 && (
        <ul className="dokumentliste" aria-label="Lagrede dokumenter">
          {dokumenter.map((d) => (
            <li key={d.id}>
              {d.slettet ? (
                <>
                  <span className="dokumentnavn dempet">«{d.tittel}» er slettet</span>
                  <button
                    type="button"
                    className="tekstknapp"
                    onClick={() => void handlinger.utfor(() => okt.gjenopprett(d.id))}
                  >
                    Gjenopprett
                  </button>
                </>
              ) : d.id === ikkePlassTil ? (
                <>
                  <span className="dokumentnavn dempet">Ikke plass i papirkurven</span>
                  <SlettForGodt id={d.id} okt={okt} handlinger={handlinger} />
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="dokumentvalg"
                    aria-current={d.id === apentId || undefined}
                    onClick={() => {
                      lukk();
                      void handlinger.utfor((valg) => okt.apne(d.id, valg));
                    }}
                  >
                    <span className="dokumentnavn">{d.tittel}</span>
                    <Opplysninger dokument={d} />
                  </button>
                  <button
                    type="button"
                    className="knapp"
                    aria-label={`Slett «${d.tittel}»`}
                    title="Slett"
                    onClick={async () => {
                      if (await handlinger.utfor((valg) => slett(d.id, valg))) {
                        settNettoppSlettet(d.id);
                      } else lukk();
                    }}
                  >
                    <Ikon navn="slett" liten />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {papirkurv.length > 0 && (
        <details className="papirkurv">
          <summary>Papirkurv ({papirkurv.length})</summary>
          <ul className="dokumentliste" aria-label="Papirkurv">
            {papirkurv.map((d) => (
              <Slettet key={d.id} dokument={d} okt={okt} handlinger={handlinger} />
            ))}
          </ul>
          <p>Tømmes automatisk etter 30 dager.</p>
        </details>
      )}
      <p className="lagringssted">
        Dokumentene ligger bare i denne nettleseren og kan forsvinne hvis du rydder nettstedsdata.
        Lagre en arbeidsfil av det du vil ta vare på.
      </p>
    </>
  );
}

function Opplysninger({ dokument }: { dokument: Dokumentinfo }) {
  const antall = dokument.bilder.length;
  return (
    <span className="opplysninger">
      {antall > 0 && <span>{antall === 1 ? '1 bilde' : `${antall} bilder`}</span>}
      <time dateTime={dokument.endret}>{narEndret(dokument.endret)}</time>
    </span>
  );
}

function Slettet({
  dokument,
  okt,
  handlinger,
}: {
  dokument: Dokumentinfo;
  okt: Okt;
  handlinger: Handlinger;
}) {
  return (
    <li>
      <span className="dokumentnavn">{dokument.tittel}</span>
      <button
        type="button"
        className="tekstknapp"
        onClick={() => void handlinger.utfor(() => okt.gjenopprett(dokument.id))}
      >
        Gjenopprett
      </button>
      <SlettForGodt id={dokument.id} okt={okt} handlinger={handlinger} />
    </li>
  );
}

/** Kan ikke angres, så det trengs to trykk på samme knapp. */
function SlettForGodt({ id, okt, handlinger }: { id: string; okt: Okt; handlinger: Handlinger }) {
  const [spor, settSpor] = useState(false);
  return (
    <button
      type="button"
      className={spor ? 'tekstknapp fare' : 'tekstknapp'}
      onBlur={() => settSpor(false)}
      onClick={() => {
        if (spor) void handlinger.utfor(() => okt.slettForGodt(id));
        else settSpor(true);
      }}
    >
      {spor ? 'Kan ikke angres. Slett?' : 'Slett for godt'}
    </button>
  );
}
