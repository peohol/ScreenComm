import { Fragment } from 'react';
import './kommentarer.css';
import type { Illustrasjon, Kommentar } from '../../dokument/skjema';
import { type Ark, MARKORRADIUS } from '../../gjengivelse/ombryting';
import { tegnMarkor } from '../../gjengivelse/tegnillustrasjon';
import { velgObjekt } from '../../illustrasjon/handlinger';
import { Kommentarfelt } from '../../illustrasjon/Kommentarfelt';
import { plasserKommentar } from '../../illustrasjon/kommentarer';
import { Tegning } from '../../illustrasjon/Tegning';
import { aktivIllustrasjon, tegningAv } from '../../illustrasjon/tilstand';
import { kommentarhandlinger } from '../../kommandoer/tegning';
import { arkskille, skillehoyde } from '../../redigering/avledet';
import type { Redaktor } from '../../redigering/redaktor';
import type { Grense } from '../../redigering/slippsted';
import { Draknapp } from '../Draknapp';
import { begynnDrag } from '../dra';
import { fraKommando } from '../Meny';

/** Et sted listen fortsetter på neste ark. */
interface Fortsettelse {
  /** Fra slutten av innholdet på arket før til toppen av innholdet på det neste, i punkt. */
  skille: number;
  start: Ark['start'];
}

/**
 * Forklaringene til nummermarkørene, under bildet. Listen leses og skrives på samme sted.
 *
 * @param blokk Illustrasjonens plass i dokumentet. Uten den vises listen uten arkskiller.
 */
export function Kommentarliste({
  data,
  blokk,
  redaktor,
}: {
  data: Illustrasjon;
  blokk?: number;
  redaktor: Redaktor;
}) {
  const { ombryting, nummerering, synlighet } = redaktor.avledet;
  const kommentarer = synlighet.get(data.id)?.synlig.kommentarer ?? [];
  if (kommentarer.length === 0) return null;
  const bilde = `Bilde ${nummerering.bilder.get(data.id)}`;
  const fortsettelser = blokk === undefined ? [] : fortsettelserI(ombryting.ark, blokk);
  const valgt =
    aktivIllustrasjon(redaktor.tilstand)?.id === data.id && tegningAv(redaktor.tilstand);

  return (
    <div data-kommentarer={data.id} data-egne-hendelser="">
      {/* Hele listen, med bildeteksten, begynner på neste ark når ingenting av den får plass. */}
      {fortsettelser
        .filter(({ start }) => start.kommentarId === kommentarer[0]?.id && start.linje === 0)
        .map(({ skille }) => (
          <Arkskille key="start" hoyde={skille} />
        ))}
      <figcaption>{bilde}</figcaption>
      <ol className="kommentarer">
        {kommentarer.map((k, i) => {
          const nummer = nummerering.kommentarer.get(k.id) ?? 0;
          const her = fortsettelser.filter(
            ({ start }) => start.kommentarId === k.id && (i > 0 || start.linje > 0),
          );
          return (
            <li
              key={k.id}
              data-kommentar={k.id}
              data-valgt={(valgt && valgt.valgt === k.id) || undefined}
            >
              {her.map(({ skille, start: { linje } }, n) => (
                <Fragment key={linje}>
                  {linje > 0 && (
                    <div
                      className="linjer"
                      style={{ '--linjer': linje - (her[n - 1]?.start.linje ?? 0) } as object}
                    />
                  )}
                  <div className={linje > 0 ? 'fortsettelse' : undefined}>
                    <Arkskille hoyde={skille} />
                    <figcaption>{`${bilde}, fortsetter`}</figcaption>
                  </div>
                </Fragment>
              ))}
              <Nummer {...{ data, redaktor, nummer }} kommentar={k} />
              <Kommentarfelt
                kommentar={k}
                illustrasjonId={data.id}
                navn={`Kommentar ${nummer}`}
                redaktor={redaktor}
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const fortsettelserI = (ark: readonly Ark[], blokk: number): Fortsettelse[] =>
  ark.flatMap(({ start }, i) => {
    const forrige = ark[i - 1];
    return forrige && start.blokk === blokk && start.kommentarId !== null
      ? [{ skille: arkskille(forrige), start }]
      : [];
  });

function Arkskille({ hoyde }: { hoyde: number }) {
  return <div className="arkskille" style={{ height: skillehoyde(hoyde) }} />;
}

/** Nummeret er håndtaket kommentaren flyttes med. */
function Nummer({
  data,
  kommentar,
  nummer,
  redaktor,
}: {
  data: Illustrasjon;
  kommentar: Kommentar;
  nummer: number;
  redaktor: Redaktor;
}) {
  const { id } = kommentar;
  const r = MARKORRADIUS;
  return (
    <Draknapp
      navn={`Flytt eller slett kommentar ${nummer}`}
      className="nummer"
      begynnDrag={(start) => begynnOmrokkering(redaktor, data.id, id, start)}
      velg={() => {
        if (tegningAv(redaktor.tilstand).valgt === id) return;
        redaktor.utfor(velgObjekt(data.id, id));
        redaktor.visning?.focus();
      }}
      grupper={() => kommentarhandlinger.map((g) => g.map((k) => fraKommando(k, redaktor)))}
    >
      <svg viewBox={`0 0 ${2 * r} ${2 * r}`} aria-hidden="true">
        <Tegning
          elementer={tegnMarkor(r, r, r, kommentar, nummer, tegningAv(redaktor.tilstand).maaler)}
        />
      </svg>
    </Draknapp>
  );
}

function begynnOmrokkering(
  redaktor: Redaktor,
  illustrasjonId: string,
  id: string,
  start: PointerEvent,
) {
  const rad = start.target instanceof Element ? start.target.closest('li') : null;
  const liste = rad?.parentElement;
  if (!rad || !liste) return;
  const rader = [...liste.children] as HTMLElement[];
  const fra = rader.indexOf(rad);
  begynnDrag(start, {
    element: rad,
    lagSpoke: () => {
      const spoke = document.createElement('div');
      const svg = rad.querySelector('.nummer > svg');
      if (svg) {
        const kopi = svg.cloneNode(true) as SVGSVGElement;
        kopi.style.width = `${svg.getBoundingClientRect().width}px`;
        spoke.append(kopi);
      }
      spoke.dataset.rund = '';
      return spoke;
    },
    maal: (y) => {
      const grense = naermesteRad(rader, y);
      return grense.pos === fra || grense.pos === fra + 1 ? null : grense;
    },
    slipp: ({ pos }) =>
      redaktor.utfor(plasserKommentar(illustrasjonId, id, rader[pos]?.dataset.kommentar ?? null)),
  });
}

/** Grensen mellom to rader. `pos` er raden den ligger foran. */
function naermesteRad(rader: readonly HTMLElement[], y: number): Grense {
  const flater = rader.map((rad) => {
    const { left, width, bottom } = rad.getBoundingClientRect();
    // Raden kan begynne med et arkskille. Nummeret står alltid ved første linje.
    const topp = rad.querySelector('.nummer')?.getBoundingClientRect().top ?? bottom;
    return { venstre: left, bredde: width, topp, bunn: bottom };
  });
  const grenser = [
    ...flater.map(({ topp, ...f }, pos) => ({ ...f, pos, y: topp - 2 })),
    ...flater.slice(-1).map((f) => ({ ...f, pos: rader.length, y: f.bunn + 2 })),
  ];
  return grenser.reduce((best, g) => (Math.abs(g.y - y) < Math.abs(best.y - y) ? g : best));
}
