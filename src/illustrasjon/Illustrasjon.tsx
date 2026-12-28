import type { Illustrasjon as Data } from '../dokument/skjema';
import type { Ark } from '../gjengivelse/ombryting';
import { tegnIllustrasjon } from '../gjengivelse/tegnillustrasjon';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { arkskille } from '../redigering/avledet';
import type { Redaktor } from '../redigering/redaktor';
import { Drahandtak } from './Drahandtak';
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
  const { ombryting, nummerering, synlighet } = redaktor.avledet;
  const plass = ombryting.plass.get(data.id);
  const synlig = synlighet.get(data.id)?.synlig;
  if (!plass || !synlig) return null;
  const nummer = nummerering.bilder.get(data.id);

  /** Hele listen, med bildeteksten, begynner på neste ark når ingenting av den får plass. */
  const listestart = ({ start }: Ark) =>
    start.blokk === blokk && start.tegn === 0 && start.kommentarId === synlig.kommentarer[0]?.id;
  /** Arkskillet rett foran listen eller en kommentar, når den fortsetter på neste ark. */
  const skilleFor = (begynner: (ark: Ark) => boolean) => {
    const forrige = ombryting.ark[ombryting.ark.findIndex(begynner) - 1];
    return forrige ? arkskille(forrige) : null;
  };
  const skilleForListe = skilleFor(listestart);

  return (
    <>
      <Drahandtak id={data.id} nummer={nummer} redaktor={redaktor} />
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
          {skilleForListe !== null && <Arkskille hoyde={skilleForListe} />}
          <Bildetekst>{`Bilde ${nummer}`}</Bildetekst>
          <ol className="kommentarer" data-egne-hendelser="">
            {synlig.kommentarer.map((k) => {
              const skille = skilleFor(
                (ark) =>
                  ark.start.blokk === blokk && ark.start.kommentarId === k.id && !listestart(ark),
              );
              return (
                <li key={k.id}>
                  {skille !== null && (
                    <>
                      <Arkskille hoyde={skille} />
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

function Arkskille({ hoyde }: { hoyde: number }) {
  return <div className="arkskille" style={{ height: `${hoyde}pt` }} />;
}

function Bildetekst({ children }: { children: string }) {
  return <figcaption>{children}</figcaption>;
}
