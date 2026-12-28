import type { CSSProperties } from 'react';
import type { Illustrasjon } from '../dokument/skjema';
import { heleBildet } from '../geometri/beskjaering';
import { type Illustrasjonsplass, illustrasjonsplass } from '../geometri/plass';
import { synlighet } from '../geometri/synlighet';
import type { Redaktor } from '../redigering/redaktor';
import { beskjaerer } from './beskjaering/handlinger';
import { Storrelseshaandtak } from './Storrelse';
import { Tegneflate } from './Tegneflate';
import { aktivIllustrasjon } from './tilstand';

/**
 * Bildet der det står på arket, med håndtaket for størrelsen. Mens bildet beskjæres, ligger hele
 * originalen over arket, og bildet beholder plassen sin, så teksten under står i ro.
 */
export function Bildeplass({
  data,
  plass,
  navn,
  redaktor,
  bildeadresse,
}: {
  data: Illustrasjon;
  plass: Illustrasjonsplass;
  navn: string;
  redaktor: Redaktor;
  bildeadresse: (id: string) => string;
}) {
  const { tilstand } = redaktor;
  const beskjaeres = beskjaerer(tilstand) && aktivIllustrasjon(tilstand)?.id === data.id;
  const vist = beskjaeres ? plassForHele(data, plass) : plass;
  return (
    <div
      className="bildeplass"
      data-beskjaerer={beskjaeres || undefined}
      style={{ '--sideforhold': vist.ramme.bredde / vist.ramme.hoyde } as CSSProperties}
    >
      {beskjaeres && (
        <div
          className="bildets-plass"
          style={{
            width: `${plass.bredde}pt`,
            aspectRatio: `${plass.ramme.bredde} / ${plass.ramme.hoyde}`,
          }}
        />
      )}
      <Tegneflate {...{ data, navn, redaktor, bildeadresse }} plass={vist}>
        {(sted) => <Storrelseshaandtak {...{ data, plass, redaktor, sted }} />}
      </Tegneflate>
    </div>
  );
}

/** Flaten under beskjæringen: hele originalen, med alt som er plassert rundt den. */
function plassForHele(
  data: Illustrasjon,
  { punkt, markorradius }: Illustrasjonsplass,
): Illustrasjonsplass {
  const { synlig } = synlighet(
    { ...data, beskjaering: heleBildet(data), visningsbredde: null },
    [],
  );
  const uendelig = { bredde: Number.POSITIVE_INFINITY, hoyde: Number.POSITIVE_INFINITY };
  return { ...illustrasjonsplass(synlig, uendelig), punkt, markorradius };
}
