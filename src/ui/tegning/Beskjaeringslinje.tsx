import { beskjaeringskommandoer } from '../../kommandoer/beskjaering';
import { synligSnarvei } from '../../kommandoer/kommando';
import { laasretning } from '../../kommandoer/tegning';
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
      ]}
    />
  );
}
