import { visSnarvei } from '../kommandoer/snarvei';
import type { Innhold } from '../redigering/omforming';
import { Ikon } from './Ikon';

const erTomt = ({ blokker: [forste, ...resten] }: Innhold) =>
  resten.length === 0 &&
  forste?.type === 'tekst' &&
  forste.stil === 'brodtekst' &&
  !forste.liste &&
  forste.innhold.length === 0;

/** Det første steget, skrevet der markøren står. Forsvinner så snart det finnes innhold. */
export function Oppfordring({ innhold }: { innhold: Innhold }) {
  if (!erTomt(innhold)) return null;
  const harTastatur = matchMedia('(pointer: fine)').matches;
  return (
    <p className="oppfordring">
      {harTastatur ? (
        <>
          Lim inn et skjermbilde med <kbd>{visSnarvei('Mod-v')}</kbd>, eller begynn å skrive.
        </>
      ) : (
        <>
          Sett inn et skjermbilde med <Ikon navn="sett-inn-bilde" />, eller begynn å skrive.
        </>
      )}
    </p>
  );
}
