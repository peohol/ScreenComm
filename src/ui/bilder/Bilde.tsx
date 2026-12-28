import { useLayoutEffect } from 'react';
import type { Illustrasjon } from '../../dokument/skjema';
import type { Illustrasjonsplass } from '../../geometri/plass';
import { Bildeplass, redigeringsplass } from '../../illustrasjon/Bildeplass';
import { Storflate } from '../../illustrasjon/Storflate';
import { Tegneflate } from '../../illustrasjon/Tegneflate';
import { erStor } from '../../illustrasjon/tilstand';
import type { Redaktor } from '../../redigering/redaktor';
import { Kommentarliste } from '../kommentarer/Kommentarliste';
import { Tilbakeknapp } from '../tegning/Tilbakeknapp';
import { Drahandtak } from './Drahandtak';

/** Bildet i dokumentet med listen under, eller begge deler i den store redigeringsflaten. */
export function Bilde({
  data,
  blokk,
  plass,
  visningszoom,
  ...felles
}: {
  data: Illustrasjon;
  blokk: number;
  plass: Illustrasjonsplass;
  navn: string;
  visningszoom: number;
  redaktor: Redaktor;
  bildeadresse: (id: string) => string;
}) {
  const { navn, redaktor } = felles;
  const stor = erStor(redaktor.tilstand, data.id);
  // Når innholdet i figuren byttes ut, flytter Safari markøren til teksten under. Bildet ville da
  // ikke lenger vært valgt, og flaten hadde lukket seg med en gang.
  // biome-ignore lint/correctness/useExhaustiveDependencies: bare når visningen byttes
  useLayoutEffect(() => {
    if (redaktor.visning?.hasFocus()) redaktor.visning.focus();
  }, [stor]);
  return (
    <>
      {stor ? (
        <>
          {/* Holder av plassen, så dokumentet står i ro til brukeren kommer tilbake. */}
          <div style={{ width: `${plass.bredde}pt`, height: `${plass.hoyde}pt` }} />
          <Storflate
            {...{ navn, redaktor }}
            plass={redigeringsplass(redaktor, data, plass)}
            id={data.id}
            knapper={<Tilbakeknapp redaktor={redaktor} />}
            liste={<Kommentarliste {...{ data, redaktor }} />}
          >
            {(utsnitt) => (
              <Tegneflate {...{ data, ...felles }} plass={utsnitt} visningszoom={1} stor />
            )}
          </Storflate>
        </>
      ) : (
        <Bildeplass {...{ data, plass, visningszoom, ...felles }} />
      )}
      {/* Rett etter bildet, fordi håndtaket ligger under det på smal skjerm. */}
      <Drahandtak id={data.id} redaktor={redaktor} />
      {!stor && <Kommentarliste {...{ data, blokk, redaktor }} />}
    </>
  );
}
