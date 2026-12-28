import { redo, undo } from 'prosemirror-history';
import { type KeyboardEvent, useLayoutEffect, useRef } from 'react';
import { skriftstabel } from '../gjengivelse/fonter';
import { TABULATOR } from '../gjengivelse/linjer';
import { TEKSTBOKSLUFT, tekstboksoppsett } from '../gjengivelse/tekstboks';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { fortsettUnder } from '../redigering/innsetting';
import type { Redaktor } from '../redigering/redaktor';
import { useFokusTilDokumentet } from './fokus';
import { avbryt, avsluttSkriving, skrivTekst } from './handlinger';
import type { Tekstboks } from './objekter/tekstboks';
import { tegningAv } from './tilstand';

/**
 * Skrivefeltet ligger nøyaktig der teksten tegnes, og bryter linjene likt. Hvert tastetrykk går
 * rett i dokumentet, så det som deles eller lagres, alltid er oppdatert.
 */
export function Tekstfelt({
  boks,
  skala,
  redaktor,
  maaler,
}: {
  boks: Tekstboks;
  /** Fra kildepiksler til cqw. */
  skala: number;
  redaktor: Redaktor;
  maaler: Tekstmaaler;
}) {
  const felt = useRef<HTMLTextAreaElement>(null);
  useFokusTilDokumentet(felt, redaktor);
  useLayoutEffect(() => {
    const e = felt.current;
    if (!e) return;
    e.focus({ preventScroll: true });
    e.setSelectionRange(e.value.length, e.value.length);
    // Angre fra nettleserens meny eller telefonen skal gjelde dokumentet, ikke bare feltet.
    const vedInndata = (hendelse: InputEvent) => {
      if (!hendelse.inputType.startsWith('history')) return;
      hendelse.preventDefault();
      redaktor.utfor(hendelse.inputType === 'historyUndo' ? undo : redo);
    };
    e.addEventListener('beforeinput', vedInndata);
    return () => e.removeEventListener('beforeinput', vedInndata);
  }, [redaktor]);

  const { skrift, linjehoyde } = tekstboksoppsett(boks, maaler);
  const cqw = (lengde: number) => `${lengde * skala}cqw`;

  const angre = (kommando: typeof undo) => {
    // Før boksen har fått tekst, er det boksen selv som angres.
    redaktor.utfor(tegningAv(redaktor.tilstand).nytt ? avbryt : kommando);
  };
  const vedTast = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const mod = e.ctrlKey || e.metaKey;
    const tast = e.key.toLowerCase();
    if (tast === 'escape') redaktor.utfor(avbryt);
    else if (mod && tast === 'enter') {
      redaktor.utfor(avsluttSkriving);
      redaktor.utfor(fortsettUnder);
    } else if (mod && tast === 'z') angre(e.shiftKey ? redo : undo);
    else if (mod && tast === 'y') angre(redo);
    else return;
    e.preventDefault();
  };

  return (
    <textarea
      ref={felt}
      className="tekstfelt"
      data-egne-hendelser=""
      aria-label="Tekst i boksen"
      placeholder="Skriv her"
      value={boks.tekst}
      spellCheck
      style={{
        width: cqw(boks.rekt.bredde),
        height: cqw(boks.rekt.hoyde),
        padding: `${cqw(TEKSTBOKSLUFT.y * boks.skriftstorrelse)} ${cqw(TEKSTBOKSLUFT.x * boks.skriftstorrelse)}`,
        fontFamily: skriftstabel(skrift.familie),
        tabSize: `${TABULATOR}em`,
        fontWeight: skrift.vekt,
        fontSize: cqw(skrift.storrelse),
        lineHeight: linjehoyde / skrift.storrelse,
        color: boks.tekstfarge,
      }}
      onChange={(e) => redaktor.utfor(skrivTekst(e.target.value))}
      onKeyDown={vedTast}
      onBlur={({ relatedTarget }) => {
        // Et bytte av fane eller et valg i verktøylinjen avslutter ikke skrivingen.
        const iVerktoy = relatedTarget?.closest('[role="toolbar"], .sprettflate, .tegneflate');
        if (document.hasFocus() && !iVerktoy) redaktor.utfor(avsluttSkriving);
      }}
    />
  );
}
