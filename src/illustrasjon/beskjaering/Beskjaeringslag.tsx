import type { ComponentProps, CSSProperties } from 'react';
import { forkort } from '../../dokument/forkort';
import type { Illustrasjon, Rekt } from '../../dokument/skjema';
import { heleBildet } from '../../geometri/beskjaering';
import { omfang } from '../../geometri/former';
import { erSynlig, type Synlighet } from '../../geometri/synlighet';
import { tegnIllustrasjon } from '../../gjengivelse/tegnillustrasjon';
import type { Tekstmaaler } from '../../gjengivelse/tekstmaal';
import { reglerFor } from '../objekter/register';
import { Tegning } from '../Tegning';
import './beskjaering.css';

interface Utenfor {
  id: string;
  navn: string;
  flate: Rekt;
}

const fallerUtenfor = (ill: Illustrasjon, { skjult, synlig }: Synlighet) =>
  ill.objekter.filter((o) => skjult.get(o.id) === 'beskaaret' && !erSynlig(o, { skjult, synlig }));

/**
 * Hele originalen, dempet utenfor utsnittet. Over dempingen ligger det som blir igjen, tegnet slik
 * det blir, også når det står utenfor bildet. Resten er svakt.
 */
export function Beskjaeringstegning({
  ill,
  resultat,
  numre,
  markorradius,
  maaler,
  bilde,
}: {
  ill: Illustrasjon;
  resultat: Synlighet;
  numre: ReadonlyMap<string, number>;
  markorradius: number;
  maaler: Tekstmaaler;
  bilde: ComponentProps<typeof Tegning>['bilde'];
}) {
  const { synlig } = resultat;
  const hele = { ...synlig, beskjaering: heleBildet(ill), kommentarer: [] };
  const sladder = synlig.objekter.filter((o) => o.type === 'sladd');
  const tegn = (ill: Illustrasjon) => tegnIllustrasjon(ill, numre, markorradius, maaler);
  // Det første elementet er bildet.
  const utenBilde = (ill: Illustrasjon) => tegn(ill).slice(1);
  // En kommentar som kommer frem igjen, får nummer når draget er ferdig.
  const kommentarer = synlig.kommentarer.filter((k) => numre.has(k.id));
  const omriss = ({ x, y, bredde, hoyde }: Rekt) => `M${x} ${y}h${bredde}v${hoyde}h${-bredde}z`;
  return (
    <>
      <Tegning elementer={tegn({ ...hele, objekter: sladder })} bilde={bilde} />
      <path
        className="utenfor-utsnittet"
        fillRule="evenodd"
        d={omriss(hele.beskjaering) + omriss(ill.beskjaering)}
      />
      <Tegning elementer={utenBilde({ ...synlig, kommentarer })} bilde={bilde} />
      <g className="svak">
        <Tegning
          elementer={utenBilde({ ...hele, objekter: [...fallerUtenfor(ill, resultat)] })}
          bilde={bilde}
        />
      </g>
    </>
  );
}

/** Det som ikke lenger blir med når bildet beskjæres slik det vises nå. */
function utenfor(ill: Illustrasjon, resultat: Synlighet, markorradius: number): Utenfor[] {
  const bort = (id: string) => resultat.skjult.get(id) === 'beskaaret';
  return [
    ...fallerUtenfor(ill, resultat).map((o) => ({
      id: o.id,
      navn: reglerFor(o).navn(o),
      flate: omfang(o),
    })),
    ...ill.kommentarer
      .filter((k) => bort(k.id))
      .map((k) => ({
        id: k.id,
        navn: k.tekst.trim() ? `Kommentar «${forkort(k.tekst)}»` : 'Kommentar',
        flate: {
          x: k.punkt.x - markorradius,
          y: k.punkt.y - markorradius,
          bredde: 2 * markorradius,
          hoyde: 2 * markorradius,
        },
      })),
  ];
}

/**
 * Rammen rundt utsnittet, målene, og hva som faller utenfor. Alt oppdateres mens det
 * dras, så brukeren ser følgen før beskjæringen er ferdig.
 */
export function Beskjaeringslag({
  ill,
  resultat,
  markorradius,
  boks,
}: {
  ill: Illustrasjon;
  resultat: Synlighet;
  markorradius: number;
  /** Plasserer et område av kilden på flaten. */
  boks: (r: Rekt) => CSSProperties;
}) {
  const { bredde, hoyde } = ill.beskjaering;
  const bort = utenfor(ill, resultat, markorradius);
  return (
    <>
      <div className="beskjaeringsramme" style={boks(ill.beskjaering)} />
      {bort.map(({ id, flate }) => (
        <div key={id} className="faller-utenfor" style={boks(flate)} />
      ))}
      <div className="beskjaeringsinfo" role="status" data-egne-hendelser="">
        <strong>{`${bredde} × ${hoyde} piksler`}</strong>
        {bort.length > 0 && <span>{`Faller utenfor: ${bort.map((u) => u.navn).join(', ')}`}</span>}
      </div>
    </>
  );
}
