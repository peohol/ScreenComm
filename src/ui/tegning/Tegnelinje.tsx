import type { ReactElement } from 'react';
import { farger } from '../../design/dokumentstil';
import { brukVerktoy, gjeldendeVerktoy, settUtseende } from '../../illustrasjon/handlinger';
import { reglerFor } from '../../illustrasjon/objekter/register';
import type { Utseende } from '../../illustrasjon/objekter/regler';
import { utseendeFor } from '../../illustrasjon/standardvalg';
import { tegningAv, VELG, valgtObjekt } from '../../illustrasjon/tilstand';
import type { Kommando } from '../../kommandoer/kommando';
import { laasretning, objektkommandoer, verktoykommandoer } from '../../kommandoer/tegning';
import type { Redaktor } from '../../redigering/redaktor';
import { Fargerad } from '../Fargerad';
import { Ikon } from '../Ikon';
import { Knapp, Kommandoknapp } from '../Knapp';
import { fraKommando, type Menygruppe, Menyknapp } from '../Meny';
import './tegnelinje.css';
import { strekprove, Valgrad } from './Valgrad';
import {
  DEKKEVNER,
  HJORNER,
  SKRIFTSTORRELSER,
  SPISSER,
  STREKVALG,
  tykkelser,
  type Valgmulighet,
} from './valg';

const fargeAv = (verdi: string) =>
  farger.find((f) => f.verdi.toLowerCase() === verdi.toLowerCase()) ?? { verdi };

/**
 * Innholdet i verktøylinjen når et bilde er valgt: verktøyene, valgene for det som er valgt eller
 * skal tegnes, og handlingene på den valgte markeringen.
 */
export function Tegnelinje({ redaktor }: { redaktor: Redaktor }) {
  const { tilstand } = redaktor;
  const { verktoy } = tegningAv(tilstand);
  const valgt = valgtObjekt(tilstand);
  const { leggTilPeker, fjernPeker, dupliser, flyttForover, flyttBakover, slettObjekt } =
    objektkommandoer;
  const medPekere = valgt?.objekt.type === 'tekstboks';

  return (
    <>
      <div className="tegnegruppe">
        {verktoykommandoer.map((k) => (
          <Verktoyknapp key={k.id} kommando={k} redaktor={redaktor} />
        ))}
      </div>
      <Egenskaper redaktor={redaktor} />
      {valgt && (
        <div className="tegnegruppe">
          {medPekere && <Kommandoknapp kommando={leggTilPeker} redaktor={redaktor} />}
          <Kommandoknapp kommando={dupliser} redaktor={redaktor} />
          <Kommandoknapp kommando={slettObjekt} redaktor={redaktor} />
        </div>
      )}
      {(valgt || verktoy !== VELG) && (
        <Menyknapp
          navn="Flere valg for markeringer"
          ikon="mer"
          grupper={() =>
            [
              valgt ? [...(medPekere ? [fjernPeker] : []), flyttForover, flyttBakover] : [],
              [laasretning],
            ].map((gruppe: Kommando[]) => gruppe.map((k) => fraKommando(k, redaktor)))
          }
        />
      )}
    </>
  );
}

function Verktoyknapp({ kommando, redaktor }: { kommando: Kommando; redaktor: Redaktor }) {
  const { id, navn, ikon, utfor, erPaa } = kommando;
  const { valg } = tegningAv(redaktor.tilstand);
  return (
    <Knapp
      navn={navn}
      ikon={ikon}
      paa={erPaa?.(redaktor.tilstand)}
      pek={id === VELG ? undefined : fargeAv(utseendeFor(valg, id).farge)}
      vedKlikk={({ detail }) => {
        redaktor.utfor(utfor);
        // Fra tastaturet: et ferdig objekt midt i bildet, klart til å flyttes med piltastene.
        if (detail === 0 && id !== VELG && redaktor.utfor(brukVerktoy(id))) {
          redaktor.visning?.focus();
        }
      }}
    />
  );
}

function Egenskaper({ redaktor }: { redaktor: Redaktor }) {
  const { verktoy: aktivt, valg } = tegningAv(redaktor.tilstand);
  const valgt = valgtObjekt(redaktor.tilstand);
  const verktoy = gjeldendeVerktoy(valgt, aktivt);
  if (!verktoy) return null;

  const { egenskaper, id } = verktoy;
  const u: Utseende = {
    ...utseendeFor(valg, id),
    ...(valgt && reglerFor(valgt.objekt).utseende(valgt.objekt, valgt.omgivelser)),
  };
  const sett = (endring: Partial<Utseende>) => redaktor.utfor(settUtseende(endring));
  const har = (e: keyof Utseende) => egenskaper.includes(e);
  const erBoks = har('skriftstorrelse');

  const rad = <E extends 'tykkelse' | 'spisser' | 'hjorneradius' | 'dekkevne' | 'skriftstorrelse'>(
    egenskap: E,
    navn: string,
    muligheter: readonly Valgmulighet<Utseende[E]>[],
    vis: (verdi: Utseende[E]) => ReactElement,
  ): Menygruppe[] =>
    har(egenskap)
      ? [
          <Valgrad
            key={egenskap}
            navn={navn}
            valg={muligheter}
            valgt={u[egenskap]}
            vis={vis}
            velg={(verdi) => sett({ [egenskap]: verdi })}
          />,
        ]
      : [];

  return (
    <div className="tegnegruppe">
      <Menyknapp
        navn={erBoks ? 'Farge på ramme og peker' : 'Farge'}
        ikon="strekfarge"
        pek={fargeAv(u.farge)}
        grupper={() => [
          <Fargerad
            key="farge"
            iMeny
            navn="Farge"
            farger={farger}
            valgt={u.farge}
            velg={(farge) => farge && sett({ farge })}
          />,
          ...(erBoks
            ? [
                [
                  {
                    id: 'ramme',
                    navn: 'Ramme rundt teksten',
                    paa: u.ramme,
                    velg: () => sett({ ramme: !u.ramme }),
                  },
                ],
              ]
            : []),
        ]}
      />
      {har('fyll') && (
        <Menyknapp
          navn={erBoks ? 'Bakgrunn' : 'Fyll'}
          ikon="fyllfarge"
          // Uten fyll viser ikonet hvit flate i ringen.
          pek={fargeAv(u.fyll ?? '#FFFFFF')}
          grupper={() => [
            <Fargerad
              key="fyll"
              iMeny
              navn={erBoks ? 'Bakgrunn' : 'Fyll'}
              uten={erBoks ? 'Ingen bakgrunn' : 'Ingen fyll'}
              farger={farger}
              valgt={u.fyll}
              velg={(fyll) => sett({ fyll })}
            />,
          ]}
        />
      )}
      {erBoks && (
        <Menyknapp
          navn="Tekststørrelse"
          ikon="tekststorrelse"
          grupper={() =>
            rad('skriftstorrelse', 'Tekststørrelse', SKRIFTSTORRELSER, (pt) => (
              <span className="skriftprove" style={{ fontSize: `${pt}pt` }}>
                Aa
              </span>
            ))
          }
        />
      )}
      {STREKVALG.some(har) && (
        <Menyknapp
          navn="Strek og form"
          ikon="strektykkelse"
          grupper={() => [
            ...rad('tykkelse', 'Tykkelse', tykkelser(id), strekprove),
            ...rad('spisser', 'Pilspiss', SPISSER, (s) => (
              <Ikon navn={SPISSER.find((v) => v.verdi === s)?.ikon ?? ''} />
            )),
            ...rad('hjorneradius', 'Hjørner', HJORNER, (pt) => (
              <span className="hjorneprove" style={{ borderStartStartRadius: `${pt}pt` }} />
            )),
            ...rad('dekkevne', 'Gjennomsiktighet', DEKKEVNER, (d) => (
              <span className="dekkprove" style={{ opacity: d, background: u.farge }} />
            )),
          ]}
        />
      )}
    </div>
  );
}
