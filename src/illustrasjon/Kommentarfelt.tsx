import { Schema } from 'prosemirror-model';
import { EditorState, Selection, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import type { Kommentar } from '../dokument/skjema';
import { fortsettUnder } from '../redigering/innsetting';
import type { Redaktor } from '../redigering/redaktor';
import { skjema } from '../redigering/skjema';
import { angring, forlaterSkriving } from './feltangring';
import { useFokusTilDokumentet } from './fokus';
import { avbryt, avsluttSkriving, skrivIObjekt, skrivTekst } from './handlinger';
import { flyttKommentar, skrivINabo, slettOgGaaTilbake } from './kommentarer';
import { aktivIllustrasjon, tegningAv } from './tilstand';

const { linjeskift } = skjema.nodes;
/** Ren tekst med linjeskift. */
const feltskjema = new Schema({
  nodes: { doc: { content: 'inline*' }, text: { group: 'inline' }, linjeskift: linjeskift.spec },
});

/** Merker endringer som allerede står i dokumentet. */
const UTENFRA = 'utenfra';

const tilNoder = (tekst: string) =>
  tekst
    .split(/\r?\n/)
    .flatMap((linje, i) => [
      ...(i > 0 ? [feltskjema.node('linjeskift')] : []),
      ...(linje ? [feltskjema.text(linje)] : []),
    ]);
const tilDok = (tekst: string) => feltskjema.node('doc', null, tilNoder(tekst));

/**
 * Teksten til én kommentar, der den kan både leses og skrives. Feltet er en liten redigeringsflate
 * for seg, og ikke et skjemafelt, fordi teksten må kunne flyte forbi et arkskille. Hvert
 * tastetrykk går rett i dokumentet, som eier teksten og angrehistorikken.
 */
export function Kommentarfelt({
  kommentar: { id, tekst },
  illustrasjonId,
  navn,
  redaktor,
}: {
  kommentar: Kommentar;
  illustrasjonId: string;
  navn: string;
  redaktor: Redaktor;
}) {
  const sted = useRef<HTMLDivElement>(null);
  const felt = useRef<EditorView | null>(null);
  useFokusTilDokumentet(sted, redaktor);
  const skrivesHer = () => {
    const { valgt, skriver } = tegningAv(redaktor.tilstand);
    return aktivIllustrasjon(redaktor.tilstand)?.id === illustrasjonId && valgt === id && skriver;
  };
  const skrives = skrivesHer();

  /** Etter skriving lenger nede skal punktet i bildet synes igjen, klart for det neste. */
  const visMarkoren = () =>
    sted.current
      ?.closest('figure')
      ?.querySelector(`[data-markor="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: 'nearest' });

  const vedTast = useEffectEvent((visning: EditorView, e: KeyboardEvent): boolean => {
    const mod = e.ctrlKey || e.metaKey;
    const angre = angring(e);
    const vedKant = (retning: 'up' | 'down') =>
      !e.shiftKey && !mod && visning.endOfTextblock(retning);
    if (angre) redaktor.utfor(angre);
    else if (e.key === 'Enter' && mod) {
      redaktor.utfor(avsluttSkriving);
      redaktor.utfor(fortsettUnder);
    } else if (e.key === 'Enter' && e.shiftKey) {
      const { tr } = visning.state;
      visning.dispatch(
        tr.replaceSelectionWith(feltskjema.node('linjeskift'), false).scrollIntoView(),
      );
    } else if (e.key === 'Enter') {
      if (redaktor.utfor(skrivINabo(1))) return true;
      visMarkoren();
      redaktor.utfor(avsluttSkriving);
    } else if (e.key === 'Escape') {
      visMarkoren();
      redaktor.utfor(avbryt);
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      redaktor.utfor(flyttKommentar(e.key === 'ArrowUp' ? -1 : 1));
    } else if (e.key === 'ArrowUp' && vedKant('up')) return redaktor.utfor(skrivINabo(-1));
    else if (e.key === 'ArrowDown' && vedKant('down')) return redaktor.utfor(skrivINabo(1));
    else if (e.key === 'Backspace' && !e.repeat && visning.state.doc.content.size === 0) {
      redaktor.utfor(slettOgGaaTilbake);
    } else return false;
    return true;
  });
  const vedTekst = useEffectEvent((ny: string) => {
    // Feltet kan ha fokus uten at dokumentet vet det, for eksempel rett etter en angring.
    if (!skrivesHer()) redaktor.utfor(skrivIObjekt(illustrasjonId, id));
    redaktor.utfor(skrivTekst(ny));
  });
  const vedFokus = useEffectEvent(() => {
    if (!skrivesHer()) redaktor.utfor(skrivIObjekt(illustrasjonId, id));
  });
  const vedForlatt = useEffectEvent((til: EventTarget | null) => {
    if (skrivesHer() && forlaterSkriving(til)) redaktor.utfor(avsluttSkriving);
  });
  const start = useEffectEvent(() => tilDok(tekst));

  useLayoutEffect(() => {
    if (!sted.current) return;
    const visning = new EditorView(
      { mount: sted.current },
      {
        state: EditorState.create({ doc: start() }),
        attributes: ({ doc }) => ({
          class: 'kommentarfelt',
          spellcheck: 'true',
          ...(doc.content.size === 0 && { 'data-tom': '' }),
        }),
        dispatchTransaction: (tr) => {
          visning.updateState(visning.state.apply(tr));
          if (tr.docChanged && !tr.getMeta(UTENFRA)) vedTekst(visning.state.doc.textContent);
        },
        handleKeyDown: vedTast,
        handlePaste: (v, { clipboardData }) => {
          const { tr } = v.state;
          const { from, to } = tr.selection;
          const noder = tilNoder(clipboardData?.getData('text/plain') ?? '');
          if (noder.length > 0) v.dispatch(tr.replaceWith(from, to, noder).scrollIntoView());
          return true;
        },
        handleDOMEvents: {
          focus: () => vedFokus(),
          blur: (v, { relatedTarget }) => {
            // Når listen får ny rekkefølge, mister feltet fokus et øyeblikk og får det tilbake.
            queueMicrotask(() => v.isDestroyed || v.hasFocus() || vedForlatt(relatedTarget));
          },
          beforeinput: (_, e) => {
            const kommando = angring(e);
            if (!kommando) return false;
            e.preventDefault();
            redaktor.utfor(kommando);
            return true;
          },
        },
      },
    );
    felt.current = visning;
    return () => {
      felt.current = null;
      visning.destroy();
    };
  }, [redaktor]);

  // Angring og endringer andre steder. Det brukeren skriver her, er allerede i feltet.
  useLayoutEffect(() => {
    const visning = felt.current;
    if (!visning || visning.state.doc.textContent === tekst) return;
    const { state } = visning;
    const ny = tilDok(tekst);
    const fra = state.doc.content.findDiffStart(ny.content);
    const til = state.doc.content.findDiffEnd(ny.content);
    if (fra === null || !til) return;
    // Like tegn på begge sider av endringen kan ellers telles to ganger.
    const overlapp = Math.max(0, fra - Math.min(til.a, til.b));
    const slutt = til.b + overlapp;
    const tr = state.tr.replace(fra, til.a + overlapp, ny.slice(fra, slutt));
    visning.dispatch(tr.setSelection(TextSelection.create(tr.doc, slutt)).setMeta(UTENFRA, true));
  }, [tekst]);

  useLayoutEffect(() => {
    const visning = felt.current;
    if (!visning || skrives === visning.hasFocus()) return;
    if (!skrives) {
      redaktor.visning?.focus();
      return;
    }
    const { tr } = visning.state;
    visning.dispatch(tr.setSelection(Selection.atEnd(tr.doc)));
    visning.focus();
    visning.dom.scrollIntoView({ block: 'nearest' });
  }, [skrives, redaktor]);

  // biome-ignore lint/a11y/useSemanticElements: et skjemafelt kan ikke dele teksten mellom arkene
  return <div ref={sted} role="textbox" tabIndex={0} aria-multiline="true" aria-label={navn} />;
}
