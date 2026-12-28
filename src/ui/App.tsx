import { useEffect, useState, useSyncExternalStore } from 'react';
import './app.css';
import { filnavn } from '../dokument/tittel';
import { lastFonter } from '../gjengivelse/lastfonter';
import { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { Festelager } from '../illustrasjon/visning';
import { kommandoer, snarveier } from '../kommandoer/register';
import type { Okt } from '../lagring/okt';
import { Redaktor } from '../redigering/redaktor';
import { erIllustrasjon } from '../redigering/skjema';
import { Beskjed } from './Beskjed';
import { Bildeverktoy } from './Bildeverktoy';
import { type Handlinger, useHandlinger } from './dokumenter/bruk';
import { Dokumentlinje } from './dokumenter/Dokumentlinje';
import { Varsel } from './dokumenter/Varsel';
import { Knapp, Kommandoknapp } from './Knapp';
import { Kontekstmeny } from './Kontekstmeny';
import { kobleOkt } from './kobling';
import { lastNed } from './lastNed';
import { Skriveflate } from './Skriveflate';
import { useSmalSkjerm, useSynligFlate } from './skall';
import { Tekstverktoy } from './Tekstverktoy';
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
      leggTilBilde: (blob) => okt.leggTilBilde(blob),
      bildeadresse: (id) => okt.bildeadresse(id),
      hentOriginal: (id) => okt.hentOriginal(id),
    },
    okt.aktivt(),
  );
  return { maaler, fester, redaktor };
}

type Arbeidsflate = Awaited<ReturnType<typeof start>>;

/** @param klar innfris når økten har åpnet det forrige dokumentet. */
export function App({ okt, klar }: { okt: Okt; klar: Promise<void> }) {
  const [flate, settFlate] = useState<Arbeidsflate | null>(null);
  const handlinger = useHandlinger(okt);
  const { visFeil } = handlinger;
  useEffect(() => {
    let aktiv = true;
    start(okt, klar, visFeil).then((f) => aktiv && settFlate(f));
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

  const eksporter = async () => {
    // Eksporten er stor og hentes først når den trengs.
    const [{ klargjorForDeling }, { lagPdf }] = await Promise.all([
      import('../deling/klargjoring'),
      import('../deling/pdf'),
    ]);
    const dokument = okt.aktivt();
    const pdf = await lagPdf(
      await klargjorForDeling(dokument, (id) => okt.hentOriginal(id), maaler),
      maaler.fonter,
    );
    const fil = new Blob([new Uint8Array(pdf)], { type: 'application/pdf' });
    lastNed(fil, filnavn(dokument.tittel, 'pdf'));
  };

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
      {erIllustrasjon(redaktor.valgtBlokk) ? (
        <Bildeverktoy redaktor={redaktor} />
      ) : (
        <Tekstverktoy redaktor={redaktor} smal={smal} />
      )}
      <div className="sluttdel">
        <Visningsvalg redaktor={redaktor} />
        <Knapp navn="Eksporter PDF" ikon="pdf" vedKlikk={() => void handlinger.utfor(eksporter)} />
      </div>
      <Varsel okt={okt} handlinger={handlinger} />
      <Skriveflate {...{ redaktor, fester, maaler }} bildeadresse={(id) => okt.bildeadresse(id)} />
      <Beskjed />
      <Kontekstmeny redaktor={redaktor} />
      <Verktoytips />
    </div>
  );
}
