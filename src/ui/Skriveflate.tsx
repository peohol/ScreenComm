import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { arkmaal, type Ombryting } from '../gjengivelse/ombryting';
import type { Festelager } from '../illustrasjon/visning';
import { type Modus, type Visningsvalg, visning } from '../kommandoer/visning';
import { ARKLUFT } from '../redigering/avledet';
import { dokumentcss } from '../redigering/dokumentcss';
import type { Redaktor } from '../redigering/redaktor';
import { Oppfordring } from './Oppfordring';
import './skriveflate.css';
import { Bilde } from './bilder/Bilde';

const PIKSLER_PER_PUNKT = 96 / 72;
const STAENDE = arkmaal('staende');
/** Smalere enn dette er arket uleselig når hele bredden vises. */
const SMALT = 640;
/** Margen i skrivevisning når skjermen er smalere enn et ark, i punkt. */
const SMAL_MARG = 12;
/** Gir brødtekst på 16 piksler. Med mindre skrift zoomer iOS inn på siden når man skriver. */
const SMAL_ZOOM = 12 / 11;

/** Hvor stort arket vises, og hvor mye plass teksten har i punkt. */
function oppsett(bredde: number, valg: Visningsvalg, { ark }: Ombryting) {
  const smalt = bredde < SMALT;
  const modus: Modus = valg.modus ?? (smalt ? 'skriving' : 'ark');
  const arkbredde = Math.max(...ark.map((a) => a.bredde));
  const plass = (bredde - (smalt ? 0 : 32)) / PIKSLER_PER_PUNKT;
  if (modus === 'ark') {
    const zoom = valg.zoom === 'tilpass' ? Math.min(1, plass / arkbredde) : valg.zoom;
    return { modus, zoom, flate: arkbredde, marg: STAENDE.marg.side };
  }
  const zoom = valg.zoom === 'tilpass' ? (smalt ? SMAL_ZOOM : 1) : valg.zoom;
  const flate = Math.min(arkbredde, plass / zoom);
  return { modus, zoom, flate, marg: flate < STAENDE.bredde ? SMAL_MARG : STAENDE.marg.side };
}

/** Arkene, og dokumentet som ligger oppå dem. Er også beholderen som ruller. */
export function Skriveflate({
  redaktor,
  fester,
  bildeadresse,
}: {
  redaktor: Redaktor;
  fester: Festelager;
  bildeadresse: (id: string) => string;
}) {
  const bord = useRef<HTMLElement>(null);
  const plass = useRef<HTMLDivElement>(null);
  const blad = useRef<HTMLDivElement>(null);
  const sted = useRef<HTMLDivElement>(null);
  const [bredde, settBredde] = useState(0);
  useSyncExternalStore(redaktor.lytt, () => redaktor.tilstand);
  const festet = useSyncExternalStore(fester.lytt, fester.hent);
  const valg = useSyncExternalStore(visning.lytt, visning.valg);

  useEffect(() => {
    if (!sted.current) return;
    const frakoble = redaktor.koble(sted.current);
    redaktor.visning?.focus();
    return frakoble;
  }, [redaktor]);

  useLayoutEffect(() => {
    const e = bord.current;
    if (!e) return;
    settBredde(e.clientWidth);
    const vakt = new ResizeObserver(() => settBredde(e.clientWidth));
    vakt.observe(e);
    return () => vakt.disconnect();
  }, []);

  const { innhold, ombryting, nummerering } = redaktor.avledet;
  const { modus, zoom, flate, marg } = oppsett(bredde || window.innerWidth, valg, ombryting);
  const arkhoyde = ombryting.ark.reduce((sum, a) => sum + a.hoyde + ARKLUFT, -ARKLUFT);

  useLayoutEffect(() => visning.meldFaktisk(zoom, modus), [zoom, modus]);
  useBevartSted(redaktor, bord, `${zoom} ${modus}`);

  useLayoutEffect(() => {
    const e = sted.current;
    if (!e || modus !== 'ark') return;
    const rett = () => rettArkskiller(e, ombryting, zoom);
    rett();
    const vakt = new ResizeObserver(rett);
    vakt.observe(e);
    return () => vakt.disconnect();
  }, [ombryting, modus, zoom]);

  // Skaleringen endrer ikke målene i siden, så plassen arkene tar, må settes i tillegg.
  useLayoutEffect(() => {
    const e = blad.current;
    if (!e || !plass.current) return;
    const tilpass = () => {
      if (plass.current) plass.current.style.blockSize = `${e.offsetHeight * zoom}px`;
    };
    tilpass();
    const vakt = new ResizeObserver(tilpass);
    vakt.observe(e);
    return () => vakt.disconnect();
  }, [zoom]);

  let topp = 0;
  return (
    <main
      ref={bord}
      className="skrivebord"
      data-modus={modus}
      data-synsfelt=""
      data-smal={flate < STAENDE.bredde || undefined}
      onPointerDown={(e) => settMarkorFraMargen(e, redaktor)}
    >
      <style>{dokumentcss}</style>
      <div ref={plass} className="bunkeplass" style={{ width: `${flate * zoom}pt` }}>
        <div
          className="bunke"
          style={
            {
              width: `${flate}pt`,
              transform: `scale(${zoom})`,
              '--visningszoom': zoom,
              '--plass': `${flate - 2 * marg}pt`,
            } as CSSProperties
          }
        >
          {modus === 'ark' &&
            ombryting.ark.map(({ start, bredde, hoyde }) => {
              const y = topp;
              topp += hoyde + ARKLUFT;
              return (
                <div
                  key={`${start.blokk}-${start.kommentarId}-${start.tegn}`}
                  className="ark"
                  style={{
                    top: `${y}pt`,
                    left: `${(flate - bredde) / 2}pt`,
                    width: `${bredde}pt`,
                    height: `${hoyde}pt`,
                  }}
                />
              );
            })}
          <div
            ref={blad}
            className="blad"
            style={{
              paddingTop: `${modus === 'ark' ? STAENDE.marg.topp : Math.min(marg, STAENDE.marg.topp)}pt`,
              minHeight: modus === 'ark' ? `${arkhoyde}pt` : undefined,
            }}
          >
            <Oppfordring innhold={innhold} />
            <div ref={sted} />
          </div>
        </div>
      </div>
      {festet.map(({ id, sted }) => {
        const blokk = innhold.blokker.findIndex((b) => b.type === 'illustrasjon' && b.id === id);
        const data = innhold.blokker[blokk];
        const plass = ombryting.plass.get(id);
        if (data?.type !== 'illustrasjon' || !plass) return null;
        const navn = `Bilde ${nummerering.bilder.get(id)}`;
        return createPortal(
          <Bilde {...{ data, blokk, plass, navn, redaktor, bildeadresse }} visningszoom={zoom} />,
          sted,
          id,
        );
      })}
    </main>
  );
}

/**
 * Ombrytingen bryter linjene slik Chromium gjør. Andre nettlesere kan bryte enkelte linjer et annet
 * sted, for eksempel etter en skråstrek i Firefox. Da rettes hvert skille, så teksten fortsatt
 * begynner øverst på neste ark i stedet for å gli lenger og lenger unna.
 */
function rettArkskiller(sted: HTMLElement, { ark }: Ombryting, zoom: number) {
  const skiller = [...sted.querySelectorAll<HTMLElement>('.arkskille')];
  if (skiller.length !== ark.length - 1) return;
  // Dokumentet begynner under toppmargen på det første arket.
  const topp = sted.getBoundingClientRect().top;
  let y = 0;
  const avvik = skiller.map((skille, i) => {
    y += (ark[i]?.hoyde ?? 0) + ARKLUFT;
    return (skille.getBoundingClientRect().bottom - topp) / zoom - y * PIKSLER_PER_PUNKT;
  });
  if (avvik.every((a) => Math.abs(a) < 1)) return;
  for (const [i, skille] of skiller.entries()) {
    const for_ = Number.parseFloat(skille.style.getPropertyValue('--retting')) || 0;
    const retting = for_ - ((avvik[i] ?? 0) - (avvik[i - 1] ?? 0));
    skille.style.setProperty('--retting', `${retting}px`);
  }
}

/** Holder stedet brukeren arbeider med, i ro på skjermen når zoom eller visning endres. */
function useBevartSted(
  redaktor: Redaktor,
  bord: React.RefObject<HTMLElement | null>,
  visningen: string,
) {
  const sted = useRef<{ pos: number; y: number } | null>(null);
  useEffect(() => {
    visning.forEndring = () => {
      const v = redaktor.visning;
      const flate = bord.current?.getBoundingClientRect();
      if (!v || !flate) return;
      const { head } = v.state.selection;
      const markor = v.coordsAtPos(head).top;
      if (markor >= flate.top && markor <= flate.bottom) {
        sted.current = { pos: head, y: markor };
        return;
      }
      const midt = { left: flate.left + flate.width / 2, top: flate.top + flate.height / 3 };
      const pos = v.posAtCoords(midt)?.pos;
      sted.current = pos === undefined ? null : { pos, y: v.coordsAtPos(pos).top };
    };
    return () => {
      visning.forEndring = null;
    };
  }, [redaktor, bord]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: kjøres når visningen er endret
  useLayoutEffect(() => {
    const husket = sted.current;
    sted.current = null;
    if (!husket || !redaktor.visning || !bord.current) return;
    bord.current.scrollTop += redaktor.visning.coordsAtPos(husket.pos).top - husket.y;
  }, [visningen]);
}

/** Et trykk i margen setter markøren på samme linje, som i andre skriveprogrammer. */
function settMarkorFraMargen(hendelse: PointerEvent<HTMLElement>, redaktor: Redaktor) {
  const { target, button, clientX, clientY } = hendelse;
  const v = redaktor.visning;
  if (!v || button !== 0 || !(target instanceof Element)) return;
  if (!target.matches('.blad, .ark, .bunke, .bunke *') || v.dom.contains(target)) return;
  const { left, right, top, bottom } = v.dom.getBoundingClientRect();
  // Under den siste blokken avgjør innsettingen hva som skjer.
  if (clientY > bottom) return;
  const treff = v.posAtCoords({
    left: Math.max(left + 1, Math.min(clientX, right - 1)),
    top: Math.max(top + 1, clientY),
  });
  if (!treff) return;
  hendelse.preventDefault();
  redaktor.settMarkor(treff.pos);
  v.focus();
}
