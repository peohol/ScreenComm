import { synligSnarvei } from '../../kommandoer/kommando';
import { storflatekommandoer } from '../../kommandoer/storflate';
import type { Redaktor } from '../../redigering/redaktor';
import { Knapp } from '../Knapp';

const { tilbake } = storflatekommandoer;

/** Ligger oppå den store redigeringsflaten. */
export function Tilbakeknapp({ redaktor }: { redaktor: Redaktor }) {
  return (
    <Knapp
      navn={tilbake.navn}
      ikon={tilbake.ikon}
      snarvei={synligSnarvei(tilbake)}
      className="bred svevende"
      vedKlikk={() => {
        redaktor.utfor(tilbake.utfor);
        redaktor.visning?.focus();
      }}
    >
      Tilbake
    </Knapp>
  );
}
