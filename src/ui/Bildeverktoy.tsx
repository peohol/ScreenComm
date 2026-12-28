import { bildehandlinger } from '../kommandoer/bilde';
import { kommandoer } from '../kommandoer/register';
import type { Redaktor } from '../redigering/redaktor';
import { enkeltverktoy, Verktoyrad } from './Verktoyrad';

/** Verktøyene som gjelder når et bilde er valgt. De står på samme plass som tekstverktøyene. */
export function Bildeverktoy({ redaktor }: { redaktor: Redaktor }) {
  const grupper = [...bildehandlinger, [kommandoer.settInnBilde]];
  const verktoy = grupper.flatMap((gruppe, g) =>
    gruppe.map((k, i) => enkeltverktoy(k, redaktor, `${g}`, 10 * g + i)),
  );
  return <Verktoyrad navn="Bilde" verktoy={verktoy} />;
}
