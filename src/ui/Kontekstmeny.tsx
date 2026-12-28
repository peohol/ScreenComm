import type { Node } from 'prosemirror-model';
import { NodeSelection } from 'prosemirror-state';
import { useEffect, useEffectEvent, useState } from 'react';
import { bildehandlinger } from '../kommandoer/bilde';
import type { Kontekstkilde } from '../kommandoer/kontekst';
import { kommandoer } from '../kommandoer/register';
import type { Redaktor } from '../redigering/redaktor';
import { fraKommando, Meny } from './Meny';
import { type Anker, VED_KNAPP, VED_OBJEKT } from './plassering';

type Grupper = NonNullable<ReturnType<Kontekstkilde>>;

/** Det som velges som en hel blokk. */
const BLOKK = '.dokument :is(figure, hr)';
/** Skrivefelt har nettleserens egen meny. */
const FELT = 'input, textarea, .kommentarfelt';

/** Sideskift som er satt inn av brukeren. */
const sideskift: Kontekstkilde = (mal, redaktor) => {
  const v = redaktor.visning;
  if (!v || !mal.matches('hr')) return null;
  redaktor.velg(v.posAtDOM(mal, 0));
  const { fjernSideskift, staende, liggende } = kommandoer;
  return [[staende, liggende], [fjernSideskift]];
};

/** Et bilde uten mer bestemte valg. */
const bilde: Kontekstkilde = (mal, redaktor) => {
  const v = redaktor.visning;
  const figur = mal.closest('figure');
  if (!v || !figur) return null;
  redaktor.velg(v.posAtDOM(figur, 0));
  return [[kommandoer.klippUt, kommandoer.kopier], ...bildehandlinger];
};

/**
 * Merket tekst. Uten utvalg beholdes nettleserens egen meny, fordi den har stavekontroll og
 * innliming.
 */
const tekst: Kontekstkilde = (_mal, redaktor) => {
  if (redaktor.tilstand.selection.empty) return null;
  const k = kommandoer;
  return [
    [k.klippUt, k.kopier, k.limInn],
    [k.fet, k.kursiv, k.gjennomstreket, k.kode, k.utheving],
    [k.punktliste, k.nummerertListe],
    [k.fjernFormatering],
  ];
};

interface Apen {
  grupper: Grupper;
  anker: Anker;
  tastatur: boolean;
  /** Menyen gjelder dokumentet slik det var da den ble åpnet. */
  doc: Node;
}

/**
 * Den ene lytteren for høyreklikk, menytasten og Shift+F10 i dokumentet.
 *
 * @param kilder Spørres før valgene for bilder, sideskift og tekst her.
 */
export function Kontekstmeny({
  redaktor,
  kilder = [],
}: {
  redaktor: Redaktor;
  kilder?: readonly Kontekstkilde[];
}) {
  const [apen, settApen] = useState<Apen | null>(null);

  const finn = (mal: Element, medTekst: boolean): Grupper | null => {
    for (const kilde of [...kilder, sideskift, bilde, ...(medTekst ? [tekst] : [])]) {
      const grupper = kilde(mal, redaktor);
      if (grupper) return grupper;
    }
    return null;
  };

  const vedHoyreklikk = useEffectEvent((e: MouseEvent) => {
    const v = redaktor.visning;
    if (!v || e.shiftKey || !(e.target instanceof Element) || !v.dom.contains(e.target)) return;
    if (e.target.closest(FELT)) return;
    const { clientX: x, clientY: y } = e;
    const { from, to } = v.state.selection;
    const truffet = v.posAtCoords({ left: x, top: y })?.pos ?? -1;
    // Ved berøring er langt trykk nettleserens egen måte å merke tekst på.
    const berort = e instanceof PointerEvent && e.pointerType === 'touch';
    const grupper = finn(e.target, !berort && truffet >= from && truffet <= to);
    if (!grupper) return;
    e.preventDefault();
    settApen({ grupper, anker: { x, y }, tastatur: false, doc: redaktor.tilstand.doc });
  });

  const vedTast = useEffectEvent((e: KeyboardEvent) => {
    const v = redaktor.visning;
    if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return false;
    if (!v?.hasFocus()) return false;
    const { selection } = v.state;
    const valgt = selection instanceof NodeSelection ? v.nodeDOM(selection.from) : null;
    const mal = valgt instanceof Element ? valgt : v.dom;
    // Menyen legges ved markeringen som er valgt, eller i den store flaten når den dekker bildet.
    const ved = mal.querySelector('.objekt[data-valgt], .storflateknapper') ?? mal;
    const grupper = finn(mal, true);
    if (!grupper) return false;
    const { left: x, top: y, bottom } = v.coordsAtPos(selection.from);
    const anker = valgt instanceof Element ? ved : { x, y, bredde: 0, hoyde: bottom - y };
    settApen({ grupper, anker, tastatur: true, doc: redaktor.tilstand.doc });
    return true;
  });

  useEffect(() => {
    /** Nettleseren sender også en contextmenu-hendelse for tasten vi nettopp har svart på. */
    let svart = false;
    const slutt = new AbortController();
    const { signal } = slutt;
    window.addEventListener(
      'keydown',
      (e) => {
        svart = vedTast(e);
        if (svart) e.preventDefault();
      },
      { signal, capture: true },
    );
    window.addEventListener(
      'mousedown',
      (e) => {
        // Ellers flytter nettleseren markøren til teksten ved siden av, og bildet er ikke valgt.
        if (e.button !== 2 || !(e.target instanceof Element)) return;
        if (e.target.closest(BLOKK) && !e.target.closest(FELT)) e.preventDefault();
      },
      { signal },
    );
    window.addEventListener('pointerdown', () => (svart = false), { signal, capture: true });
    window.addEventListener(
      'contextmenu',
      (e) => {
        if (svart) e.preventDefault();
        else vedHoyreklikk(e);
        svart = false;
      },
      { signal },
    );
    return () => slutt.abort();
  }, []);

  if (!apen || apen.doc !== redaktor.tilstand.doc) return null;
  return (
    <Meny
      anker={apen.anker}
      navn="Handlinger"
      fokuser={apen.tastatur}
      sider={apen.anker instanceof Element ? VED_OBJEKT : VED_KNAPP}
      grupper={apen.grupper.map((g) => g.map((k) => fraKommando(k, redaktor)))}
      vedLukk={() => settApen(null)}
    />
  );
}
