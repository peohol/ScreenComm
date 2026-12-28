import {
  type CSSProperties,
  type PointerEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import './tegneflate.css';
import { snitt } from '../dokument/rekt';
import type { Illustrasjon, Objekt, Punkt, Rekt } from '../dokument/skjema';
import { plasser, punktFra, punktTil } from '../geometri/avbildning';
import { omfang } from '../geometri/former';
import type { Illustrasjonsplass } from '../geometri/plass';
import { erSynlig, type Synlighet, synlighet } from '../geometri/synlighet';
import { tegnIllustrasjon } from '../gjengivelse/tegnillustrasjon';
import type { Redaktor } from '../redigering/redaktor';
import { Beskjaeringslag, Beskjaeringstegning } from './beskjaering/Beskjaeringslag';
import { beskjaer, flytterUtsnittet } from './beskjaering/gest';
import { velgKant } from './beskjaering/handlinger';
import { medStedIRo, useFokusTilDokumentet } from './fokus';
import { draHaandtak, flyttObjekt, type Gest, tegn } from './gest';
import { avsluttSkriving, medObjekt, velgObjekt } from './handlinger';
import { finnVerktoy, reglerFor } from './objekter/register';
import type { Haandtak, Omgivelser } from './objekter/regler';
import { rekthaandtak } from './objekter/rekthaandtak';
import { Tegning, visningsrute } from './Tegning';
import { Tekstfelt } from './Tekstfelt';
import { aktivIllustrasjon, medAlleSladder, medNytt, tegningAv } from './tilstand';

/** Så langt må pekeren flytte seg før et trykk blir et drag, i skjermpiksler. */
const DRAGSTART = { mouse: 3, pen: 4, touch: 8 };
/** Så langt utenfor streken et trykk fortsatt treffer den. */
const TREFFMARGIN = { mouse: 6, pen: 8, touch: 14 };
const forPeker = (grenser: typeof DRAGSTART, type: string) =>
  grenser[type as keyof typeof grenser] ?? grenser.mouse;

/** Mindre sider enn dette, i skjermpiksler, får bare håndtak i hjørnene. */
const PLASS_TIL_KANTHAANDTAK = 36;

interface Drag {
  gest: Gest;
  peker: number;
  start: Punkt;
  punkter: [Punkt, ...Punkt[]];
  flyttet: boolean;
  shift: boolean;
  bilde: number;
  vist: Illustrasjon | null;
}

/**
 * Bildet med markeringer, og det som trengs for å tegne og redigere dem. Flaten måles når den
 * brukes, så den virker likt ved alle størrelser og zoomnivåer.
 */
export function Tegneflate({
  data,
  plass,
  navn,
  redaktor,
  bildeadresse,
  children,
}: {
  data: Illustrasjon;
  plass: Illustrasjonsplass;
  navn: string;
  redaktor: Redaktor;
  bildeadresse: (id: string) => string;
  /** Mer oppå bildet når det er valgt. Får en funksjon som plasserer et punkt i kilden. */
  children?: (sted: (p: Punkt) => CSSProperties) => ReactNode;
}) {
  const { tilstand, avledet } = redaktor;
  const tegning = tegningAv(tilstand);
  const aktiv = aktivIllustrasjon(tilstand)?.id === data.id;
  const beskjaerer = aktiv && tegning.beskjaerer;
  const verktoy = aktiv && !beskjaerer ? finnVerktoy(tegning.verktoy) : undefined;
  const { ramme, punkt, markorradius } = plass;
  const omgivelser = { punkt, original: data.kildestorrelse, maaler: tegning.maaler };

  const bildeflate = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [utkast, settUtkast] = useState<Illustrasjon | null>(null);

  const lagret = medAlleSladder(tilstand, data);
  const grunnlag = aktiv ? medNytt(lagret, tegning.nytt) : lagret;
  const vist = utkast ?? grunnlag;
  const resultat =
    (vist === lagret && avledet.synlighet.get(data.id)) || synlighetAv(vist, redaktor);
  // Markeringer som er skjult av en sladd, kan fortsatt velges og flyttes frem igjen.
  const underSladd = (o: Objekt) =>
    !erSynlig(o, resultat) && resultat.skjult.get(o.id) === 'sladdet';
  const synlige = vist.objekter.filter((o) =>
    o.type === 'sladd'
      ? snitt(o.rekt, vist.beskjaering)
      : erSynlig(o, resultat) || (aktiv && underSladd(o)),
  );
  const valgt = aktiv ? (synlige.find((o) => o.id === tegning.valgt) ?? null) : null;
  const skriveboks = valgt?.type === 'tekstboks' && tegning.skriver ? valgt : null;
  // Skrivefeltet viser teksten mens den redigeres.
  const tegnes = skriveboks
    ? medObjekt(resultat.synlig, { ...skriveboks, tekst: '' })
    : resultat.synlig;

  const tilSkjerm = () => {
    const flate = bildeflate.current?.getBoundingClientRect() ?? new DOMRect();
    return plasser(ramme, flate.width / ramme.bredde, flate);
  };
  const kildepunkt = (e: { clientX: number; clientY: number }): Punkt => {
    const { x, y } = punktFra(tilSkjerm(), { x: e.clientX, y: e.clientY });
    // Hundredels piksler er mer enn nøyaktig nok, og holder arbeidsfilen liten.
    return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
  };
  const treff = (p: Punkt, pekertype: string): Objekt | null => {
    const margin = forPeker(TREFFMARGIN, pekertype) / tilSkjerm().skala;
    const ovenfra = [
      ...synlige.filter((o) => o.type === 'sladd'),
      ...synlige.filter((o) => o.type !== 'sladd'),
    ].reverse();
    return ovenfra.find((o) => reglerFor(o).treffer(o, p, margin)) ?? null;
  };

  // --- Drag ---

  const oppdater = useEffectEvent(() => {
    const d = drag.current;
    if (!d?.flyttet) return;
    d.bilde = 0;
    d.vist = d.gest.vis(d.punkter, d.shift || tegning.laast);
    settUtkast(d.vist);
  });
  const slutt = useEffectEvent((fullfor: boolean) => {
    const d = drag.current;
    if (!d) return;
    cancelAnimationFrame(d.bilde);
    if (fullfor) oppdater();
    drag.current = null;
    settUtkast(null);
    if (!fullfor) return;
    if (!d.flyttet) d.gest.klikk();
    else if (d.vist) {
      const { gest, vist } = d;
      if (beskjaerer) medStedIRo(bildeflate.current, () => gest.ferdig(vist));
      else gest.ferdig(vist);
    }
  });
  useEffect(() => {
    const vedTast = (e: KeyboardEvent) => {
      const d = drag.current;
      if (!d) return;
      if (e.key === 'Shift') {
        d.shift = e.type === 'keydown';
        oppdater();
      } else if (e.key === 'Escape' && e.type === 'keydown') {
        slutt(false);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', vedTast, true);
    window.addEventListener('keyup', vedTast, true);
    return () => {
      window.removeEventListener('keydown', vedTast, true);
      window.removeEventListener('keyup', vedTast, true);
      if (drag.current) cancelAnimationFrame(drag.current.bilde);
      drag.current = null;
    };
  }, []);

  const kanter = beskjaerer ? rekthaandtak(vist.beskjaering) : [];

  const velgGest = (e: PointerEvent, p: Punkt): Gest | null => {
    const id = e.target instanceof Element && e.target.closest('[data-haandtak]');
    if (beskjaerer) {
      const kant = id && kanter.find((h) => h.id === id.getAttribute('data-haandtak'));
      return beskjaer(redaktor, data, kant || null, p);
    }
    const haandtak =
      id &&
      valgt &&
      reglerFor(valgt)
        .haandtak(valgt, omgivelser)
        .find((h) => h.id === id.getAttribute('data-haandtak'));
    if (haandtak) return draHaandtak(redaktor, grunnlag, valgt, haandtak, p);

    const truffet = treff(p, e.pointerType);
    // Rammen rundt boksen det skrives i, flytter den. Alt annet avslutter skrivingen.
    if (tegning.skriver && aktiv && truffet !== valgt) redaktor.utfor(avsluttSkriving);
    const paaValgt = !!valgt && !!truffet && reglerFor(valgt).treffer(valgt, p, 0);
    if (verktoy && !(truffet === valgt && truffet && !verktoy.tegnerOver)) {
      // En ny boks uten tekst forsvinner når brukeren tegner noe annet.
      const ill = truffet !== valgt || !truffet ? lagret : grunnlag;
      return tegn(redaktor, ill, verktoy, p, truffet);
    }
    if (!truffet) {
      if (tegning.valgt && aktiv) redaktor.utfor(velgObjekt(data.id, null));
      return null;
    }
    const varValgt = truffet === valgt || paaValgt;
    if (truffet !== valgt) redaktor.utfor(velgObjekt(data.id, truffet.id));
    return flyttObjekt(redaktor, grunnlag, truffet, p, varValgt && !tegning.skriver);
  };

  const vedNed = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) {
      // En finger til betyr at brukeren vil zoome eller rulle, ikke tegne.
      slutt(false);
      return;
    }
    if (e.button !== 0 || !e.isPrimary) return;
    if (e.target instanceof Element && e.target.closest('[data-egne-hendelser]')) return;
    const p = kildepunkt(e);
    const gest = velgGest(e, p);
    if (!gest) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      gest,
      peker: e.pointerId,
      start: { x: e.clientX, y: e.clientY },
      punkter: [p],
      flyttet: false,
      shift: e.shiftKey,
      bilde: 0,
      vist: null,
    };
    if (!tegningAv(redaktor.tilstand).skriver) redaktor.visning?.focus();
  };

  const vedFlytt = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) {
      if (e.pointerType === 'mouse') {
        const p = kildepunkt(e);
        const over = beskjaerer ? null : treff(p, 'mouse');
        const flytter = beskjaerer
          ? flytterUtsnittet(data, p)
          : over && (!verktoy || (over === valgt && !verktoy.tegnerOver));
        e.currentTarget.style.cursor = flytter ? 'move' : verktoy || beskjaerer ? 'crosshair' : '';
      }
      return;
    }
    if (e.pointerId !== d.peker) return;
    const avstand = Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y);
    if (!d.flyttet && avstand < forPeker(DRAGSTART, e.pointerType)) return;
    d.flyttet = true;
    d.shift = e.shiftKey;
    // Alle mellompunktene gir en jevn strek også når skjermen ikke rekker å tegne hvert av dem.
    const alle = e.nativeEvent.getCoalescedEvents();
    d.punkter.push(...(alle.length > 0 ? alle : [e.nativeEvent]).map(kildepunkt));
    d.bilde ||= requestAnimationFrame(() => oppdater());
  };

  /** Høyreklikk og langt trykk velger det som treffes, slik at menyen gjelder det. */
  const vedMeny = (e: ReactMouseEvent) => {
    slutt(false);
    const { pointerType = 'mouse' } = e.nativeEvent as globalThis.PointerEvent;
    const medTastatur = e.button !== 2 && pointerType !== 'touch';
    if (medTastatur || (e.target instanceof Element && e.target.closest('.tekstfelt'))) return;
    if (beskjaerer) return;
    const truffet = treff(kildepunkt(e), pointerType);
    if (truffet !== valgt) redaktor.utfor(velgObjekt(data.id, truffet?.id ?? null));
  };

  /** Det sladdene skjuler. Sladdene er med, så et utsnitt aldri røper noe. */
  const tegnUnderSladd = () => {
    const sladder = resultat.synlig.objekter.filter((o) => o.type === 'sladd');
    const skjulte = vist.objekter.filter((o) => o !== skriveboks && underSladd(o));
    if (skjulte.length === 0) return [];
    const alt = { ...resultat.synlig, objekter: [...sladder, ...skjulte], kommentarer: [] };
    // Det første elementet er bildet.
    return tegnIllustrasjon(alt, new Map(), markorradius, tegning.maaler).slice(1);
  };

  const cqw = plasser(ramme, 100 / ramme.bredde);
  const sted = (p: Punkt) => {
    const { x, y } = punktTil(cqw, p);
    return { left: `${x}cqw`, top: `${y}cqw` };
  };
  const boks = (r: Rekt) => ({
    ...sted(r),
    width: `${r.bredde * cqw.skala}cqw`,
    height: `${r.hoyde * cqw.skala}cqw`,
  });
  const bilde = { adresse: bildeadresse(data.bildeId), ...data.kildestorrelse };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: verktøyene har egne knapper og snarveier
    <div
      className="tegneflate"
      data-tegner={beskjaerer ? 'beskjaer' : verktoy?.id}
      onPointerDown={vedNed}
      onPointerMove={vedFlytt}
      onPointerUp={() => slutt(true)}
      onPointerCancel={() => slutt(false)}
      onLostPointerCapture={() => slutt(false)}
      // Hindrer at nettleseren flytter fokus, og at ProseMirror tar trykket.
      onMouseDown={(e) => drag.current && e.preventDefault()}
      onDragStart={(e) => drag.current && e.preventDefault()}
      onContextMenu={vedMeny}
    >
      <div
        ref={bildeflate}
        className="bildeflate"
        style={{ width: `${plass.bredde}pt`, aspectRatio: `${ramme.bredde} / ${ramme.hoyde}` }}
      >
        <svg
          className="tegning"
          data-valgt={aktiv || undefined}
          role="img"
          aria-label={navn}
          viewBox={visningsrute(ramme)}
        >
          {beskjaerer ? (
            <Beskjaeringstegning
              {...{ resultat, markorradius, bilde }}
              ill={vist}
              numre={avledet.nummerering.kommentarer}
              maaler={tegning.maaler}
            />
          ) : (
            <Tegning
              elementer={tegnIllustrasjon(
                tegnes,
                avledet.nummerering.kommentarer,
                markorradius,
                tegning.maaler,
              )}
              bilde={bilde}
            />
          )}
          {aktiv && !beskjaerer && (
            <g className="svak">
              <Tegning elementer={tegnUnderSladd()} bilde={bilde} />
            </g>
          )}
        </svg>
        {beskjaerer && <Beskjaeringslag {...{ resultat, markorradius, boks }} ill={vist} />}
        {kanter.map((h) => (
          <Haandtaksknapp
            key={h.id}
            haandtak={h}
            fokus={tegning.haandtak === h.id}
            sted={sted(h.punkt)}
            vedFokus={() => {
              if (tegningAv(redaktor.tilstand).haandtak !== h.id) redaktor.utfor(velgKant(h.id));
            }}
            redaktor={redaktor}
          />
        ))}
        {aktiv &&
          !beskjaerer &&
          synlige.map((o) => (
            <Objektlag
              key={o.id}
              objekt={o}
              haandtak={o === valgt ? synligeHaandtak(o, omgivelser, plass) : null}
              fokus={tegning.haandtak}
              flate={
                (o.type === 'sladd' && snitt(o.rekt, vist.beskjaering)) ||
                (o.type === 'tekstboks' ? o.rekt : omfang(o))
              }
              skjult={underSladd(o)}
              sted={sted}
              boks={boks}
              vedFokus={(id) => {
                const { valgt, haandtak, skriver } = tegningAv(redaktor.tilstand);
                if (skriver || (valgt === o.id && haandtak === id)) return;
                redaktor.utfor(velgObjekt(data.id, o.id, id));
              }}
              redaktor={redaktor}
            >
              {o === skriveboks && (
                <Tekstfelt {...{ redaktor, maaler: tegning.maaler }} boks={o} skala={cqw.skala} />
              )}
            </Objektlag>
          ))}
        {aktiv && !beskjaerer && children?.(sted)}
      </div>
    </div>
  );
}

function Objektlag({
  objekt,
  flate,
  skjult,
  haandtak,
  fokus,
  sted,
  boks,
  vedFokus,
  redaktor,
  children,
}: {
  objekt: Objekt;
  flate: Rekt;
  /** Dekket av en sladd, så objektet ikke blir med når dokumentet deles. */
  skjult: boolean;
  /** null når objektet ikke er valgt. */
  haandtak: readonly Haandtak[] | null;
  fokus: string | null;
  sted: (p: Punkt) => CSSProperties;
  boks: (r: Rekt) => CSSProperties;
  vedFokus: (haandtak: string | null) => void;
  redaktor: Redaktor;
  children: React.ReactNode;
}) {
  const knapp = useRef<HTMLButtonElement>(null);
  useFokusTilDokumentet(knapp, redaktor);
  const navn = reglerFor(objekt).navn(objekt);
  return (
    <>
      <button
        ref={knapp}
        type="button"
        className="objekt"
        data-valgt={haandtak ? '' : undefined}
        data-ramme={trengerRamme(objekt) || undefined}
        data-type={objekt.type}
        data-skjult={skjult || undefined}
        aria-label={skjult ? `${navn}, skjult av sladd og blir ikke delt` : navn}
        aria-pressed={!!haandtak}
        style={boks(flate)}
        onFocus={() => vedFokus(null)}
      >
        {skjult && <span>Skjult av sladd</span>}
      </button>
      {children && (
        <div className="tekstplass" style={sted(flate)}>
          {children}
        </div>
      )}
      {haandtak?.map((h) => (
        <Haandtaksknapp
          key={h.id}
          haandtak={h}
          fokus={fokus === h.id}
          sted={sted(h.punkt)}
          vedFokus={() => vedFokus(h.id)}
          redaktor={redaktor}
        />
      ))}
    </>
  );
}

function Haandtaksknapp({
  haandtak,
  fokus,
  sted,
  vedFokus,
  redaktor,
}: {
  haandtak: Haandtak;
  fokus: boolean;
  sted: CSSProperties;
  vedFokus: () => void;
  redaktor: Redaktor;
}) {
  const knapp = useRef<HTMLButtonElement>(null);
  useFokusTilDokumentet(knapp, redaktor);
  return (
    <button
      ref={knapp}
      type="button"
      className="haandtak"
      data-haandtak={haandtak.id}
      data-art={haandtak.art}
      data-fokus={fokus || undefined}
      aria-label={haandtak.navn}
      title={haandtak.art === 'ny' ? haandtak.navn : undefined}
      style={{ ...sted, cursor: haandtak.peker }}
      onFocus={vedFokus}
    />
  );
}

/** Former der håndtakene ikke viser alene hva som er valgt. */
const trengerRamme = (o: Objekt) =>
  o.type === 'frihand' ||
  o.type === 'ellipse' ||
  (o.type === 'tekstboks' && !o.ramme && !o.bakgrunn);

/** Håndtakene det er plass til. Små objekter får bare hjørner, så de ikke ligger oppå hverandre. */
function synligeHaandtak(
  objekt: Objekt,
  omgivelser: Omgivelser,
  { tilArk }: Illustrasjonsplass,
): Haandtak[] {
  const alle = reglerFor(objekt).haandtak(objekt, omgivelser);
  if (!alle.some((h) => h.art === 'hjorne')) return alle;
  const { bredde, hoyde } = omfang(objekt);
  const plass = (PLASS_TIL_KANTHAANDTAK * 72) / 96 / tilArk.skala;
  return alle.filter(
    (h) => h.art !== 'kant' || (h.id === 'n' || h.id === 's' ? bredde > plass : hoyde > plass),
  );
}

/** Synligheten til en illustrasjon som er i endring, med sladdene fra resten av dokumentet. */
function synlighetAv(ill: Illustrasjon, redaktor: Redaktor): Synlighet {
  // En sladd fra en annen visning kan være den som dras akkurat nå.
  const egne = new Set(ill.objekter.map((o) => o.id));
  const andres = redaktor.avledet.innhold.blokker.flatMap((b) =>
    b.type === 'illustrasjon' && b.id !== ill.id && b.bildeId === ill.bildeId
      ? b.objekter.flatMap((o) => (o.type === 'sladd' && !egne.has(o.id) ? [o] : []))
      : [],
  );
  return synlighet(ill, andres);
}
