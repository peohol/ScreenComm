import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { Punkt, Rekt, Storrelse } from '../dokument/skjema';
import type { Illustrasjonsplass } from '../geometri/plass';
import { plassIUtsyn } from '../geometri/utsyn';
import type { Redaktor } from '../redigering/redaktor';
import { lukkStor } from './handlinger';
import { SYNSFELT } from './Lupe';
import { reglerFor } from './objekter/register';
import './storflate.css';
import { flateTil } from './Tegneflate';
import { aktivIllustrasjon, erStor, PANORER, tegningAv, valgtObjekt } from './tilstand';
import { utsyn } from './utsyn';

/** Så mye ett hakk på musehjulet, eller en bevegelse på styreflaten, kan endre zoomen. */
const STORSTE_HJULSTEG = 30;
const LINJEHOYDE = 16;

/**
 * Den store redigeringsflaten. Den dekker dokumentet, men ligger fortsatt inne i illustrasjonen,
 * så tastatur, menyer og angring er de samme. Tegneflaten får et vindu mot kilden i stedet for
 * hele illustrasjonen, og vet ikke noe om zoom.
 */
export function Storflate({
  id,
  navn,
  plass,
  redaktor,
  knapper,
  liste,
  children,
}: {
  id: string;
  navn: string;
  plass: Illustrasjonsplass;
  redaktor: Redaktor;
  /** Ligger oppå flaten. */
  knapper: ReactNode;
  /** Ligger ved siden av utsynet, og tar ikke plass når den er tom. */
  liste: ReactNode;
  children: (plass: Illustrasjonsplass) => ReactNode;
}) {
  const lag = useRef<HTMLDivElement>(null);
  /** Der bildet vises. */
  const flate = useRef<HTMLDivElement>(null);
  const [storrelse, settStorrelse] = useState<Storrelse | null>(null);
  const [mellomrom, settMellomrom] = useState(false);
  const a = useSyncExternalStore(utsyn.lytt, utsyn.hent);
  const { verktoy, haandtak, skriver, beskjaerer } = tegningAv(redaktor.tilstand);
  const valgt = valgtObjekt(redaktor.tilstand);

  const maal = useEffectEvent((bord: Element) => {
    if (!lag.current || !flate.current) return;
    const { x, y, width, height } = bord.getBoundingClientRect();
    Object.assign(lag.current.style, {
      left: `${x}px`,
      top: `${y}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
    const { width: bredde, height: hoyde } = flate.current.getBoundingClientRect();
    if (storrelse) utsyn.settFlate({ bredde, hoyde }, skriver);
    else utsyn.apne(plass.ramme, { bredde, hoyde });
    if (bredde !== storrelse?.bredde || hoyde !== storrelse.hoyde) settStorrelse({ bredde, hoyde });
  });

  useLayoutEffect(() => {
    const e = lag.current;
    const bord = e?.parentElement?.closest(SYNSFELT);
    if (!e || !bord || !flate.current) return;
    const { scrollTop, scrollLeft } = bord;
    e.showPopover();
    maal(bord);
    const slutt = new AbortController();
    const { signal } = slutt;
    const vakt = new ResizeObserver(() => maal(bord));
    vakt.observe(bord);
    // Utsynet får mindre plass når den første kommentaren kommer.
    vakt.observe(flate.current);
    window.visualViewport?.addEventListener('resize', () => maal(bord), { signal });
    window.visualViewport?.addEventListener('scroll', () => maal(bord), { signal });
    return () => {
      slutt.abort();
      vakt.disconnect();
      // Tilbake til samme sted, om ikke brukeren har gått videre i teksten.
      queueMicrotask(() => {
        if (redaktor.valgtBlokk?.attrs.data?.id === id) bord.scrollTo(scrollLeft, scrollTop);
      });
    };
  }, [id, redaktor]);

  // plassForHele lager en ny ramme hver gang.
  const { x, y, bredde, hoyde } = plass.ramme;
  useLayoutEffect(() => utsyn.settRamme({ x, y, bredde, hoyde }), [x, y, bredde, hoyde]);

  // Hele originalen skal synes når beskjæringen begynner, og hele resultatet når den er ferdig eller
  // angres. Underveis beholdes zoomen, så en kant kan plasseres nøyaktig.
  const omriss = beskjaerer ? null : aktivIllustrasjon(redaktor.tilstand)?.beskjaering;
  // biome-ignore lint/correctness/useExhaustiveDependencies: bare når det som vises, er et annet
  useLayoutEffect(() => utsyn.tilpass(), [omriss]);

  // Bildet sto i ro mens brukeren skrev. Nå kan det følge flaten igjen.
  useLayoutEffect(() => {
    if (storrelse && !skriver) utsyn.settFlate(storrelse, false);
  }, [storrelse, skriver]);

  // Det som er valgt eller skrives i, skal synes, også når det velges med Tab eller flyttes med
  // piltastene, og når skjermtastaturet kommer opp.
  const objekt = valgt?.objekt;
  // biome-ignore lint/correctness/useExhaustiveDependencies: størrelsen endrer hva som synes
  useLayoutEffect(() => {
    if (!objekt || !valgt) return;
    const fokusert = reglerFor(objekt)
      .haandtak(objekt, valgt.omgivelser)
      .find((h) => h.id === haandtak);
    const rekt: Rekt = fokusert
      ? { ...fokusert.punkt, bredde: 0, hoyde: 0 }
      : flateTil(objekt, plass.markorradius, valgt.illustrasjon.beskjaering);
    utsyn.vis(rekt, skriver);
  }, [objekt, haandtak, skriver, storrelse]);

  // --- Zoom og panorering ---

  /** Pekerne som er nede i flaten. */
  const nede = useRef(new Map<number, Punkt>());
  const iFlaten = ({ x, y }: Punkt): Punkt => {
    const r = flate.current?.getBoundingClientRect();
    return { x: x - (r?.x ?? 0), y: y - (r?.y ?? 0) };
  };
  const grip = (paa: boolean) => {
    if (flate.current) flate.current.toggleAttribute('data-griper', paa);
  };
  const griper = () => !!flate.current?.hasAttribute('data-griper');

  const vedHjul = useEffectEvent((e: WheelEvent) => {
    e.preventDefault();
    const enhet =
      e.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? LINJEHOYDE
        : e.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? (storrelse?.hoyde ?? 1)
          : 1;
    // Et knip på styreflaten kommer også som hjul med Ctrl.
    if (e.ctrlKey || e.metaKey) {
      const steg = Math.max(-STORSTE_HJULSTEG, Math.min(e.deltaY * enhet, STORSTE_HJULSTEG));
      const rundt = iFlaten({ x: e.clientX, y: e.clientY });
      utsyn.zoom(utsyn.hent().skala * Math.exp(-steg / 100), rundt);
    } else utsyn.panorer(-e.deltaX * enhet, -e.deltaY * enhet);
  });

  const vedMellomrom = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== ' ' || !(e.target instanceof Element)) return;
    if (e.type === 'keyup') return settMellomrom(false);
    if (!redaktor.visning?.dom.contains(e.target)) return;
    if (e.target.closest('[data-egne-hendelser]')) return;
    e.preventDefault();
    e.stopPropagation();
    settMellomrom(true);
  });

  useEffect(() => {
    const slutt = new AbortController();
    const { signal } = slutt;
    // React lytter passivt på hjulet, og kan ikke hindre at nettleseren zoomer siden.
    flate.current?.addEventListener('wheel', vedHjul, { passive: false, signal });
    window.addEventListener('keydown', vedMellomrom, { capture: true, signal });
    window.addEventListener('keyup', vedMellomrom, { capture: true, signal });
    window.addEventListener('blur', () => settMellomrom(false), { signal });
    return () => slutt.abort();
  }, []);

  const vedNedForst = (e: PointerEvent) => {
    if (e.isPrimary) {
      nede.current.clear();
      grip(false);
    }
    if (erEgen(e.target)) return;
    nede.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // To fingre flytter og zoomer uansett verktøy. Tegneflaten avbryter det den første begynte på.
    if (e.pointerType === 'touch' && nede.current.size === 2) grip(true);
    if (e.button === 1) {
      e.stopPropagation();
      taTak(e);
    }
  };
  const taTak = (e: PointerEvent) => {
    // Med midtre knapp trengs mouseup, se under.
    if (e.button === 0) e.preventDefault();
    grip(true);
    flate.current?.setPointerCapture(e.pointerId);
    redaktor.visning?.focus();
  };
  const vedFlytt = (e: PointerEvent) => {
    if (!nede.current.has(e.pointerId)) return;
    const for_ = tyngdepunkt(nede.current);
    nede.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!griper()) return;
    e.stopPropagation();
    const naa = tyngdepunkt(nede.current);
    utsyn.panorer(naa.x - for_.x, naa.y - for_.y);
    if (for_.spenn > 0) {
      utsyn.zoom((utsyn.hent().skala * naa.spenn) / for_.spenn, iFlaten(naa));
    }
  };
  const vedOpp = (e: PointerEvent) => {
    nede.current.delete(e.pointerId);
    if (nede.current.size === 0) grip(false);
  };

  const utsynsplass = useMemo(
    () => storrelse && plassIUtsyn(plass, a, storrelse),
    [plass, a, storrelse],
  );
  return (
    <div
      ref={lag}
      className="storflate"
      popover="manual"
      {...{ role: 'group', 'aria-label': `Rediger ${navn.toLowerCase()}` }}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: zoom og hånd har egne knapper */}
      <div
        ref={flate}
        className="utsyn"
        data-flate="bilde"
        data-synsfelt=""
        data-panorer={mellomrom || verktoy === PANORER || undefined}
        onPointerDownCapture={vedNedForst}
        // Ingenting i tegningen tok trykket, så det flytter utsynet.
        onPointerDown={(e) =>
          e.button === 0 && !e.defaultPrevented && !erEgen(e.target) && taTak(e)
        }
        onPointerMoveCapture={vedFlytt}
        onPointerUpCapture={vedOpp}
        onPointerCancelCapture={vedOpp}
        // Dokumentet under skal ikke flytte markøren eller fokus.
        onMouseDown={(e) => !erEgen(e.target) && e.preventDefault()}
        // På Linux limer midtre knapp inn i dokumentet når den slippes.
        onMouseUp={(e) => e.button === 1 && e.preventDefault()}
        onKeyDown={(e) => {
          // Knappene oppå flaten har egne taster, og dokumentet får ikke se denne.
          if (e.key !== 'Escape' || e.defaultPrevented || !erStor(redaktor.tilstand)) return;
          if (!(e.target instanceof Element) || !e.target.closest('.storflateknapper')) return;
          e.preventDefault();
          redaktor.utfor(lukkStor);
          redaktor.visning?.focus();
        }}
      >
        {utsynsplass && children(utsynsplass)}
        <div className="storflateknapper" data-flate="lys" data-egne-hendelser="">
          {knapper}
        </div>
      </div>
      <div className="storflateliste" data-flate="lys">
        {liste}
      </div>
    </div>
  );
}

const erEgen = (mal: EventTarget) =>
  mal instanceof Element && !!mal.closest('[data-egne-hendelser]');

/** Midten av pekerne, og avstanden mellom de to første. */
function tyngdepunkt(pekere: ReadonlyMap<number, Punkt>): Punkt & { spenn: number } {
  const [en, to] = [...pekere.values()];
  if (!en) return { x: 0, y: 0, spenn: 0 };
  if (!to) return { ...en, spenn: 0 };
  return {
    x: (en.x + to.x) / 2,
    y: (en.y + to.y) / 2,
    spenn: Math.hypot(en.x - to.x, en.y - to.y),
  };
}
