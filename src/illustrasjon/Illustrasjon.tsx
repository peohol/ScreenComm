import type { Illustrasjon as Data } from '../dokument/skjema';
import { synlighet } from '../geometri/synlighet';
import { tegnIllustrasjon } from '../gjengivelse/tegnillustrasjon';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { arkskille } from '../redigering/avledet';
import type { Redaktor } from '../redigering/redaktor';
import { Tegning, visningsrute } from './Tegning';

/** Bildet med markeringer, og kommentarlisten under. Størrelsen bestemmes av ombrytingen. */
export function Illustrasjon({
  data,
  blokk,
  valgt,
  redaktor,
  maaler,
  bildeadresse,
}: {
  data: Data;
  blokk: number;
  valgt: boolean;
  redaktor: Redaktor;
  maaler: Tekstmaaler;
  bildeadresse: (id: string) => string;
}) {
  const { ombryting, nummerering } = redaktor.avledet;
  const plass = ombryting.plass.get(data.id);
  if (!plass) return null;
  const { synlig } = synlighet(data);
  const nummer = nummerering.bilder.get(data.id);

  /** Arkskillet som hører rett foran en kommentar, når listen fortsetter på neste ark. */
  const skilleFor = (kommentarId: string) => {
    const i = ombryting.ark.findIndex(
      ({ start }) => start.blokk === blokk && start.kommentarId === kommentarId,
    );
    const forrige = ombryting.ark[i - 1];
    return forrige ? arkskille(forrige) : null;
  };

  return (
    <>
      <svg
        className="tegning"
        data-valgt={valgt || undefined}
        role="img"
        aria-label={`Bilde ${nummer}`}
        viewBox={visningsrute(plass.ramme)}
        style={{ width: `${plass.bredde}pt`, height: `${plass.hoyde}pt` }}
      >
        <Tegning
          elementer={tegnIllustrasjon(synlig, nummerering.kommentarer, plass.markorradius, maaler)}
          bilde={{ adresse: bildeadresse(data.bildeId), ...data.kildestorrelse }}
        />
      </svg>
      {synlig.kommentarer.length > 0 && (
        <>
          <Bildetekst>{`Bilde ${nummer}`}</Bildetekst>
          <ol className="kommentarer" data-egne-hendelser="">
            {synlig.kommentarer.map((k) => {
              const skille = skilleFor(k.id);
              return (
                <li key={k.id}>
                  {skille !== null && (
                    <>
                      <div className="arkskille" style={{ height: `${skille}pt` }} />
                      <Bildetekst>{`Bilde ${nummer}, fortsetter`}</Bildetekst>
                    </>
                  )}
                  <span className="nummer" style={{ background: k.farge }}>
                    {nummerering.kommentarer.get(k.id)}
                  </span>
                  <span className="kommentar">{k.tekst}</span>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </>
  );
}

function Bildetekst({ children }: { children: string }) {
  return <figcaption>{children}</figcaption>;
}
