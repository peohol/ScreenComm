import { useEffect, useState, useSyncExternalStore } from 'react';
import './app.css';
import { nyttDokument } from '../dokument/lag';
import { lastFonter } from '../gjengivelse/lastfonter';
import { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { Festelager } from '../illustrasjon/visning';
import { kommandoer, snarveier } from '../kommandoer/register';
import { Redaktor } from '../redigering/redaktor';
import { Knapp, Kommandoknapp } from './Knapp';
import { minnebilder } from './minnebilder';
import { Skriveflate } from './Skriveflate';

async function start() {
  const maaler = new Tekstmaaler(await lastFonter());
  const bilder = minnebilder();
  const fester = new Festelager();
  const redaktor = new Redaktor(
    { maaler, snarveier, illustrasjonsvisning: fester.lagVisning, ...bilder },
    nyttDokument(),
  );
  return { maaler, bilder, fester, redaktor };
}

type Arbeidsflate = Awaited<ReturnType<typeof start>>;

export function App() {
  const [flate, settFlate] = useState<Arbeidsflate | null>(null);
  useEffect(() => {
    let aktiv = true;
    start().then((f) => aktiv && settFlate(f));
    return () => {
      aktiv = false;
    };
  }, []);
  return flate && <Arbeid {...flate} />;
}

function Arbeid({ maaler, bilder, fester, redaktor }: Arbeidsflate) {
  useSyncExternalStore(redaktor.lytt, () => redaktor.tilstand);

  const eksporter = async () => {
    // Eksporten er stor og hentes først når den trengs.
    const [{ klargjorForDeling }, { lagPdf }] = await Promise.all([
      import('../deling/klargjoring'),
      import('../deling/pdf'),
    ]);
    const dokument = { ...nyttDokument(), ...redaktor.avledet.innhold };
    const grunnlag = await klargjorForDeling(dokument, bilder.hentOriginal, maaler);
    const pdf = await lagPdf(grunnlag, maaler.fonter);
    const lenke = document.createElement('a');
    lenke.href = URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: 'application/pdf' }));
    lenke.download = `${dokument.tittel || 'Uten tittel'}.pdf`;
    lenke.click();
    setTimeout(() => URL.revokeObjectURL(lenke.href), 60_000);
  };

  return (
    <>
      <div className="verktoylinje" role="toolbar" aria-label="Verktøy">
        {Object.values(kommandoer).map((k) => (
          <Kommandoknapp key={k.id} kommando={k} redaktor={redaktor} />
        ))}
        <Knapp navn="Eksporter PDF" ikon="pdf" vedKlikk={eksporter} />
      </div>
      <main className="skrivebord">
        <Skriveflate {...{ redaktor, fester, maaler }} bildeadresse={bilder.bildeadresse} />
      </main>
    </>
  );
}
