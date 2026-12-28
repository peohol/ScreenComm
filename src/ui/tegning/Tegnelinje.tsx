import type { ComponentProps, ReactElement } from 'react';
import { farger } from '../../design/dokumentstil';
import { brukVerktoy, gjeldendeVerktoy, settUtseende } from '../../illustrasjon/handlinger';
import { reglerFor } from '../../illustrasjon/objekter/register';
import type { Utseende } from '../../illustrasjon/objekter/regler';
import { utseendeFor } from '../../illustrasjon/standardvalg';
import { settStorrelse, valgtStorrelse } from '../../illustrasjon/storrelsevalg';
import { erStor, tegningAv, VELG, valgtObjekt } from '../../illustrasjon/tilstand';
import { beskjaeringskommandoer } from '../../kommandoer/beskjaering';
import { bildekommandoer } from '../../kommandoer/bilde';
import type { Kommando } from '../../kommandoer/kommando';
import { storflatekommandoer } from '../../kommandoer/storflate';
import { laasretning, lupe, objektkommandoer, verktoykommandoer } from '../../kommandoer/tegning';
import type { Redaktor } from '../../redigering/redaktor';
import { Fargerad } from '../Fargerad';
import { Ikon } from '../Ikon';
import { Knapp } from '../Knapp';
import type { Menygruppe, Menyknapp } from '../Meny';
import { enkeltverktoy, menyverktoy, type Verktoy, Verktoyrad } from '../Verktoyrad';
import './tegnelinje.css';
import { strekprove, Valgrad } from './Valgrad';
import {
  BILDESTORRELSER,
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

/** De viktigste verktøyene blir stående lengst når linjen er smal. Slett og farge går foran resten. */
const viktighet = (nummer: number) => 2 * nummer + 1;
const SLETT = 2;
const FARGE = 4;
/** Den store flaten er viktigst på smal skjerm, der bildet er lite. */
const STOR = 8;
const LUPE = 50;
const BESKJAER = 12;
const SENERE = 100;

/**
 * Verktøylinjen når et bilde er valgt: verktøyene, valgene for det som er valgt eller skal tegnes,
 * og handlingene på den valgte markeringen.
 */
export function Tegnelinje({ redaktor }: { redaktor: Redaktor }) {
  const { leggTilPeker, fjernPeker, dupliser, slettObjekt, ...andre } = objektkommandoer;
  const { redigerBilde, panorer } = storflatekommandoer;
  const stor = erStor(redaktor.tilstand);
  const valgt = valgtObjekt(redaktor.tilstand);
  const erKommentar = valgt?.objekt.type === 'kommentar';
  const pekere = valgt?.objekt.type === 'tekstboks';
  const enkel = (k: Kommando, gruppe: string, viktig: number) =>
    enkeltverktoy(k, redaktor, gruppe, viktig);
  const bareIMer = (gruppe: string, ...kommandoer: Kommando[]) =>
    kommandoer.map((k) => {
      const { knapp: _, ...uten } = enkel(k, gruppe, SENERE);
      return uten;
    });

  const verktoy: Verktoy[] = [
    ...verktoykommandoer.map((k, i) => ({
      ...enkel(k, 'verktoy', viktighet(i)),
      knapp: <Verktoyknapp kommando={k} redaktor={redaktor} />,
    })),
    ...egenskaper(redaktor),
    enkel(lupe, 'syn', LUPE),
    enkel(stor ? panorer : redigerBilde, 'syn', STOR),
    ...(pekere ? [enkel(leggTilPeker, 'objekt', SENERE)] : []),
    ...(erKommentar
      ? [enkel(andre.kommentarOpp, 'objekt', SENERE), enkel(andre.kommentarNed, 'objekt', SENERE)]
      : valgt
        ? [enkel(dupliser, 'objekt', SENERE)]
        : []),
    ...(valgt ? [enkel(slettObjekt, 'objekt', SLETT)] : []),
    enkel(beskjaeringskommandoer.beskjaer, 'bilde', BESKJAER),
    ...(stor ? [] : [storrelse(redaktor)]),
    enkel(bildekommandoer.settInnBilde, 'bilde', SENERE),
    ...(pekere ? bareIMer('flere', fjernPeker) : []),
    ...(valgt && !erKommentar ? bareIMer('flere', andre.flyttForover, andre.flyttBakover) : []),
    ...bareIMer('laas', laasretning),
  ];
  return <Verktoyrad navn="Markeringer" verktoy={verktoy} />;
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

/** Hvor stort bildet er på arket. Zoom er noe annet og står for seg, ytterst til høyre. */
function storrelse(redaktor: Redaktor): Verktoy {
  const navn = 'Størrelse på arket';
  return menyverktoy({
    id: 'storrelse',
    gruppe: 'bilde',
    viktighet: SENERE - 2,
    navn,
    ikon: 'skaler',
    grupper: () => [
      <Valgrad
        key="storrelse"
        navn={navn}
        valg={BILDESTORRELSER}
        valgt={valgtStorrelse(redaktor.tilstand)}
        vis={(andel) => (andel === null ? 'Auto' : `${100 * andel} %`)}
        velg={(andel) => redaktor.utfor(settStorrelse(andel))}
      />,
    ],
  });
}

/** Utseendet til det som er valgt eller skal tegnes. */
function egenskaper(redaktor: Redaktor): Verktoy[] {
  const { verktoy: aktivt, valg } = tegningAv(redaktor.tilstand);
  const valgt = valgtObjekt(redaktor.tilstand);
  const verktoy = gjeldendeVerktoy(valgt, aktivt);
  if (!verktoy) return [];

  const { egenskaper: felt, id } = verktoy;
  const u: Utseende = {
    ...utseendeFor(valg, id),
    ...(valgt && reglerFor(valgt.objekt).utseende(valgt.objekt, valgt.omgivelser)),
  };
  const sett = (endring: Partial<Utseende>) => redaktor.utfor(settUtseende(endring));
  const har = (e: keyof Utseende) => felt.includes(e);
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

  const meny = (
    id: string,
    viktighet: number,
    navn: string,
    ikon: string,
    grupper: () => Menygruppe[],
    pek?: ComponentProps<typeof Menyknapp>['pek'],
  ) => menyverktoy({ id, viktighet, navn, ikon, grupper, pek, gruppe: 'utseende' });

  const farge = () => [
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
  ];
  const fyllnavn = erBoks ? 'Bakgrunn' : 'Fyll';
  const fyll = () => [
    <Fargerad
      key="fyll"
      iMeny
      navn={fyllnavn}
      uten={erBoks ? 'Ingen bakgrunn' : 'Ingen fyll'}
      farger={farger}
      valgt={u.fyll}
      velg={(fyll) => sett({ fyll })}
    />,
  ];
  const storrelse = () =>
    rad('skriftstorrelse', 'Tekststørrelse', SKRIFTSTORRELSER, (pt) => (
      <span className="skriftprove" style={{ fontSize: `${pt}pt` }}>
        Aa
      </span>
    ));
  const strek = () => [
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
    ...(har('forbindelse')
      ? [
          [
            {
              id: 'forbindelse',
              navn: 'Strek til detaljen',
              paa: u.forbindelse,
              velg: () => sett({ forbindelse: !u.forbindelse }),
            },
          ],
        ]
      : []),
  ];

  const fargenavn = erBoks ? 'Farge på ramme og peker' : 'Farge';
  return [
    har('farge') && meny('farge', FARGE, fargenavn, 'strekfarge', farge, fargeAv(u.farge)),
    // Uten fyll viser ikonet hvit flate i ringen.
    har('fyll') && meny('fyll', SENERE, fyllnavn, 'fyllfarge', fyll, fargeAv(u.fyll ?? '#FFFFFF')),
    erBoks && meny('tekststorrelse', SENERE, 'Tekststørrelse', 'tekststorrelse', storrelse),
    STREKVALG.some(har) && meny('strek', SENERE - 1, 'Strek og form', 'strektykkelse', strek),
  ].filter((v) => v !== false);
}
