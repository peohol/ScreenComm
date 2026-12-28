import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { arkmaal } from '../gjengivelse/ombryting';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { Illustrasjon } from '../illustrasjon/Illustrasjon';
import type { Festelager } from '../illustrasjon/visning';
import { ARKLUFT } from '../redigering/avledet';
import { dokumentcss } from '../redigering/dokumentcss';
import type { Redaktor } from '../redigering/redaktor';
import { Drahandtak } from './bilder/Drahandtak';

const BREDDE = arkmaal('liggende').bredde;

/** Arkene, og dokumentet som ligger oppå dem. */
export function Skriveflate({
  redaktor,
  fester,
  maaler,
  bildeadresse,
}: {
  redaktor: Redaktor;
  fester: Festelager;
  maaler: Tekstmaaler;
  bildeadresse: (id: string) => string;
}) {
  const sted = useRef<HTMLDivElement>(null);
  useSyncExternalStore(redaktor.lytt, () => redaktor.tilstand);
  const festet = useSyncExternalStore(fester.lytt, fester.hent);

  useEffect(() => {
    if (!sted.current) return;
    const frakoble = redaktor.koble(sted.current);
    redaktor.visning?.focus();
    return frakoble;
  }, [redaktor]);

  const { innhold, ombryting } = redaktor.avledet;
  const { marg } = arkmaal('staende');
  let topp = 0;
  return (
    <div className="bunke" style={{ width: `${BREDDE}pt` }}>
      <style>{dokumentcss}</style>
      {ombryting.ark.map(({ start, bredde, hoyde }) => {
        const y = topp;
        topp += hoyde + ARKLUFT;
        return (
          <div
            key={`${start.blokk}-${start.kommentarId}-${start.tegn}`}
            className="ark"
            style={{
              top: `${y}pt`,
              left: `${(BREDDE - bredde) / 2}pt`,
              width: `${bredde}pt`,
              height: `${hoyde}pt`,
            }}
          />
        );
      })}
      <div className="blad" style={{ paddingTop: `${marg.topp}pt`, minHeight: `${topp}pt` }}>
        <div ref={sted} />
      </div>
      {festet.map(({ id, sted, valgt }) => {
        const blokk = innhold.blokker.findIndex((b) => b.type === 'illustrasjon' && b.id === id);
        const data = innhold.blokker[blokk];
        if (data?.type !== 'illustrasjon') return null;
        return createPortal(
          <>
            <Drahandtak id={id} redaktor={redaktor} />
            <Illustrasjon {...{ data, blokk, valgt, redaktor, maaler, bildeadresse }} />
          </>,
          sted,
          id,
        );
      })}
    </div>
  );
}
