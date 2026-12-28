import { erStor } from '../../illustrasjon/tilstand';
import { beskjaeringskommandoer } from '../../kommandoer/beskjaering';
import { synligSnarvei } from '../../kommandoer/kommando';
import { storflatekommandoer } from '../../kommandoer/storflate';
import { laasretning, lupe } from '../../kommandoer/tegning';
import type { Redaktor } from '../../redigering/redaktor';
import { Knapp } from '../Knapp';
import { enkeltverktoy, Verktoyrad } from '../Verktoyrad';

/** Verktøylinjen mens et bilde beskjæres. Bare det som gjelder beskjæringen, er med. */
export function Beskjaeringslinje({ redaktor }: { redaktor: Redaktor }) {
  const { ferdigBeskaaret, nullstillBeskjaering } = beskjaeringskommandoer;
  return (
    <Verktoyrad
      navn="Beskjæring"
      verktoy={[
        {
          ...enkeltverktoy(ferdigBeskaaret, redaktor, 'ferdig', 1),
          ekstra: 52,
          knapp: (
            <Knapp
              className="bred"
              navn={ferdigBeskaaret.navn}
              ikon={ferdigBeskaaret.ikon}
              snarvei={synligSnarvei(ferdigBeskaaret)}
              vedKlikk={() => redaktor.utfor(ferdigBeskaaret.utfor)}
            >
              {ferdigBeskaaret.navn}
            </Knapp>
          ),
        },
        enkeltverktoy(nullstillBeskjaering, redaktor, 'valg', 2),
        enkeltverktoy(laasretning, redaktor, 'valg', 3),
        enkeltverktoy(lupe, redaktor, 'syn', 5),
        ...(erStor(redaktor.tilstand)
          ? [enkeltverktoy(storflatekommandoer.panorer, redaktor, 'syn', 4)]
          : []),
      ]}
    />
  );
}
