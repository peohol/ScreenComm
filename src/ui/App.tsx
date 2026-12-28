import { useEffect, useState, useSyncExternalStore } from 'react';
import './app.css';
import { lastFonter } from '../gjengivelse/lastfonter';
import { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { beskjaerer } from '../illustrasjon/beskjaering/handlinger';
import { aktivIllustrasjon, tegnetilstand } from '../illustrasjon/tilstand';
import { Festelager } from '../illustrasjon/visning';
import { beskjaeringskilde } from '../kommandoer/beskjaering';
import { kommandoer, snarveier } from '../kommandoer/register';
import { storflatekilde } from '../kommandoer/storflate';
import { markeringskilde } from '../kommandoer/tegning';
import type { Okt } from '../lagring/okt';
import { Redaktor } from '../redigering/redaktor';
import { Beskjed } from './Beskjed';
import { Eksportknapp } from './deling/Eksportknapp';
import { type Handlinger, useHandlinger } from './dokumenter/bruk';
import { Dokumentlinje } from './dokumenter/Dokumentlinje';
import { Varsel } from './dokumenter/Varsel';
import { Kommandoknapp } from './Knapp';
import { Kontekstmeny } from './Kontekstmeny';
import { kobleOkt } from './kobling';
import { Skriveflate } from './Skriveflate';
import { useSmalSkjerm, useSynligFlate } from './skall';
import { Tekstverktoy } from './Tekstverktoy';
import { Beskjaeringslinje } from './tegning/Beskjaeringslinje';
import { Tegnelinje } from './tegning/Tegnelinje';
import { Verktoytips } from './Verktoytips';
import { Visningsvalg } from './Visningsvalg';

async function start(okt: Okt, klar: Promise<void>, vedBildefeil: Handlinger['visFeil']) {
  // Vent på dokumentet, så brukeren aldri begynner på et ark som blir byttet ut.
  const [fonter] = await Promise.all([lastFonter(), klar]);
  const maaler = new Tekstmaaler(fonter);
  const fester = new Festelager();
  const redaktor = new Redaktor(
    {
      maaler,
      snarveier,
      vedBildefeil,
      illustrasjonsvisning: fester.lagVisning,
      utvidelser: [tegnetilstand(maaler)],
      leggTilBilde: (blob) => okt.leggTilBilde(blob),
      bildeadresse: (id) => okt.bildeadresse(id),
      hentOriginal: (id) => okt.hentOriginal(id),
    },
    okt.aktivt(),
  );
  return { maaler, fester, redaktor };
}

/** Det mest bestemte først. */
const KILDER = [beskjaeringskilde, markeringskilde, storflatekilde];

type Arbeidsflate = Awaited<ReturnType<typeof start>>;

/** @param klar innfris når økten har åpnet det forrige dokumentet. */
export function App({ okt, klar }: { okt: Okt; klar: Promise<void> }) {
  const [flate, settFlate] = useState<Arbeidsflate | null>(null);
  const handlinger = useHandlinger(okt);
  const { visFeil } = handlinger;
  useEffect(() => {
    let aktiv = true;
    start(okt, klar, visFeil).then(
      (f) => aktiv && settFlate(f),
      // Kastes under tegningen, slik at feilgrensen viser hva som skjedde.
      (feil) =>
        aktiv &&
        settFlate(() => {
          throw feil;
        }),
    );
    return () => {
      aktiv = false;
    };
  }, [okt, klar, visFeil]);
  return flate && <Arbeid {...flate} okt={okt} handlinger={handlinger} />;
}

function Arbeid({
  maaler,
  fester,
  redaktor,
  okt,
  handlinger,
}: Arbeidsflate & { okt: Okt; handlinger: Handlinger }) {
  useSyncExternalStore(redaktor.lytt, () => redaktor.tilstand);
  useEffect(() => kobleOkt(okt, redaktor), [okt, redaktor]);

  const smal = useSmalSkjerm();
  useSynligFlate(redaktor);

  return (
    <div className="skall">
      <header className="dokumentdel">
        <Dokumentlinje okt={okt} handlinger={handlinger} />
      </header>
      <div className="historikkdel">
        <Kommandoknapp kommando={kommandoer.angre} redaktor={redaktor} />
        <Kommandoknapp kommando={kommandoer.gjorOm} redaktor={redaktor} />
      </div>
      {beskjaerer(redaktor.tilstand) ? (
        <Beskjaeringslinje redaktor={redaktor} />
      ) : aktivIllustrasjon(redaktor.tilstand) ? (
        <Tegnelinje redaktor={redaktor} />
      ) : (
        <Tekstverktoy redaktor={redaktor} smal={smal} />
      )}
      <div className="sluttdel">
        <Visningsvalg redaktor={redaktor} />
        <Eksportknapp
          dokument={() => okt.aktivt()}
          hentOriginal={(id) => okt.hentOriginal(id)}
          maaler={maaler}
          valgtIllustrasjon={() => aktivIllustrasjon(redaktor.tilstand)?.id ?? null}
        />
      </div>
      <Varsel okt={okt} handlinger={handlinger} />
      <Skriveflate {...{ redaktor, fester }} bildeadresse={(id) => okt.bildeadresse(id)} />
      <Beskjed />
      <Kontekstmeny redaktor={redaktor} kilder={KILDER} />
      <Verktoytips />
    </div>
  );
}
