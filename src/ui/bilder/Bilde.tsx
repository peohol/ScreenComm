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
  return (
    <>
      <Drahandtak id={data.id} redaktor={redaktor} />
      {erStor(redaktor.tilstand, data.id) ? (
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
        <>
          <Bildeplass {...{ data, plass, visningszoom, ...felles }} />
          <Kommentarliste {...{ data, blokk, redaktor }} />
        </>
      )}
    </>
  );
}
