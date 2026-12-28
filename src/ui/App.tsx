import { useEffect, useState, useSyncExternalStore } from 'react';
import './app.css';
import { lastFonter } from '../gjengivelse/lastfonter';
import { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { aktivIllustrasjon, tegnetilstand } from '../illustrasjon/tilstand';
import { Festelager } from '../illustrasjon/visning';
import { bildekommandoer } from '../kommandoer/bilde';
import { historikkommandoer } from '../kommandoer/historikk';
import { snarveier } from '../kommandoer/register';
import { tekstkommandoer } from '../kommandoer/tekst';
import type { Okt } from '../lagring/okt';
import { Redaktor } from '../redigering/redaktor';
import { Eksportknapp } from './deling/Eksportknapp';
import { type Handlinger, useHandlinger } from './dokumenter/bruk';
import { Dokumentlinje } from './dokumenter/Dokumentlinje';
import { Varsel } from './dokumenter/Varsel';
import { Kommandoknapp } from './Knapp';
import { kobleOkt } from './kobling';
import { Skriveflate } from './Skriveflate';
import { Tegnelinje } from './tegning/Tegnelinje';
import { Verktoytips } from './Verktoytips';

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

  return (
    <>
      <header className="topp">
        <div className="verktoylinje">
          <Dokumentlinje okt={okt} handlinger={handlinger} />
          <div className="verktoy" role="toolbar" aria-label="Verktøy">
            {Object.values(historikkommandoer).map((k) => (
              <Kommandoknapp key={k.id} kommando={k} redaktor={redaktor} />
            ))}
            {aktivIllustrasjon(redaktor.tilstand) ? (
              <Tegnelinje redaktor={redaktor} />
            ) : (
              Object.values(tekstkommandoer).map((k) => (
                <Kommandoknapp key={k.id} kommando={k} redaktor={redaktor} />
              ))
            )}
            <Kommandoknapp kommando={bildekommandoer.settInnBilde} redaktor={redaktor} />
            <Eksportknapp
              dokument={() => okt.aktivt()}
              hentOriginal={(id) => okt.hentOriginal(id)}
              maaler={maaler}
            />
          </div>
        </div>
        <Varsel okt={okt} handlinger={handlinger} />
      </header>
      <main className="skrivebord">
        <Skriveflate {...{ redaktor, fester }} bildeadresse={(id) => okt.bildeadresse(id)} />
      </main>
      <Verktoytips />
    </>
  );
}
