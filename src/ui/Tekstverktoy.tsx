import type { CSSProperties } from 'react';
import type { Tekststil } from '../dokument/skjema';
import { fargekommandoer, fargevalg, sisteFarge, velgFarge } from '../kommandoer/farger';
import type { Kommando } from '../kommandoer/kommando';
import { kommandoer } from '../kommandoer/register';
import { stilkommandoer } from '../kommandoer/tekst';
import type { Redaktor } from '../redigering/redaktor';
import { type Fargemerke, gjeldendeFarge, gjeldendeStil } from '../redigering/tekst';
import { Fargerad } from './Fargerad';
import { Ikon } from './Ikon';
import { Kommandoknapp } from './Knapp';
import { fraKommando, Menyknapp } from './Meny';
import { enkeltverktoy, type Verktoy, Verktoyrad } from './Verktoyrad';

const STIL: Record<Tekststil, Kommando> = {
  brodtekst: stilkommandoer.brodtekst,
  overskrift1: stilkommandoer.overskrift1,
  overskrift2: stilkommandoer.overskrift2,
  overskrift3: stilkommandoer.overskrift3,
  kode: stilkommandoer.kodeavsnitt,
};

/** Verktøyene som gjelder når brukeren skriver. Rekkefølgen er fast, også når noe ikke gjelder. */
export function Tekstverktoy({ redaktor, smal }: { redaktor: Redaktor; smal: boolean }) {
  const enkel = (kommando: Kommando, gruppe: string, viktighet: number) =>
    enkeltverktoy(kommando, redaktor, gruppe, viktighet);
  const meny = (liste: readonly Kommando[]) => liste.map((k) => fraKommando(k, redaktor));

  const stil = gjeldendeStil(redaktor.tilstand);
  const gjeldende = stil && STIL[stil];
  const harAvsnitt = redaktor.kan(stilkommandoer.brodtekst.utfor);
  const stilnavn = gjeldende?.navn ?? (harAvsnitt ? 'Flere stiler' : 'Stil');
  const sidevalg = () => meny(Object.values(kommandoer).filter((k) => SIDEVALG.has(k.id)));

  const verktoy: Verktoy[] = [
    {
      id: 'stil',
      gruppe: 'stil',
      viktighet: 1,
      ekstra: smal ? 0 : 96,
      knapp: (
        <Menyknapp
          navn={`Avsnittsstil: ${stilnavn}`}
          av={!harAvsnitt}
          ikon={gjeldende?.ikon ?? 'brodtekst'}
          className={smal ? '' : 'bred stilvalg'}
          grupper={() => [meny(Object.values(stilkommandoer))]}
        >
          {!smal && (
            <>
              <span>{stilnavn}</span>
              <Ikon navn="vinkel-ned" liten />
            </>
          )}
        </Menyknapp>
      ),
      mer: () => [meny(Object.values(stilkommandoer))],
    },
    enkel(kommandoer.fet, 'tegn', 2),
    enkel(kommandoer.kursiv, 'tegn', 9),
    enkel(kommandoer.gjennomstreket, 'tegn', 12),
    enkel(kommandoer.kode, 'tegn', 13),
    fargeverktoy('farge', redaktor, 10),
    fargeverktoy('utheving', redaktor, 8),
    enkel(kommandoer.fjernFormatering, 'tegn', 14),
    enkel(kommandoer.punktliste, 'liste', 4),
    enkel(kommandoer.nummerertListe, 'liste', 7),
    enkel(kommandoer.nivaUt, 'liste', 5),
    enkel(kommandoer.nivaInn, 'liste', 6),
    enkel(kommandoer.settInnBilde, 'sett-inn', 3),
    {
      id: 'side',
      gruppe: 'sett-inn',
      viktighet: 11,
      ekstra: 16,
      knapp: (
        <Menyknapp navn="Side" ikon="sideskift" className="bred" grupper={() => [sidevalg()]}>
          <Ikon navn="vinkel-ned" liten />
        </Menyknapp>
      ),
      mer: () => [sidevalg()],
    },
  ];
  return <Verktoyrad navn="Tekst" verktoy={verktoy} />;
}

const SIDEVALG = new Set(['sideskift', 'fjern-sideskift', 'staende', 'liggende']);

/** Knappen setter fargen brukeren valgte sist. Pilen ved siden av viser alle. */
function fargeverktoy(navn: Fargemerke, redaktor: Redaktor, viktighet: number): Verktoy {
  const kommando = fargekommandoer[navn];
  const { uten, farger } = fargevalg[navn];
  const farge = sisteFarge(navn);
  const palett = (tittel: string) => (
    <Fargerad
      key={navn}
      iMeny
      navn={tittel}
      uten={uten}
      farger={farger}
      valgt={gjeldendeFarge(redaktor.tilstand, navn)}
      velg={(verdi) => redaktor.utfor(velgFarge(navn, verdi))}
    />
  );
  return {
    id: kommando.id,
    gruppe: 'tegn',
    viktighet,
    ekstra: 18,
    knapp: (
      <span className="delt" style={{ '--ikon-pek': farge, '--ikon-tusj': farge } as CSSProperties}>
        <Kommandoknapp kommando={kommando} redaktor={redaktor} />
        <Menyknapp
          navn={`Velg ${kommando.navn.toLowerCase()}`}
          ikon="vinkel-ned"
          className="bred pil"
          av={!redaktor.kan(kommando.utfor)}
          grupper={() => [palett(kommando.navn)]}
        />
      </span>
    ),
    mer: () => [palett(kommando.navn)],
  };
}
