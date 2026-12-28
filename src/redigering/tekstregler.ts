import { chainCommands } from 'prosemirror-commands';
import { InputRule, inputRules, undoInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { EditorState, Plugin } from 'prosemirror-state';
import type { Tekststil } from '../dokument/skjema';
import { type Avsnittsattributter, skjema } from './skjema';
import {
  enterIKode,
  enterIListe,
  type Listetype,
  slettBakoverVedStart,
  type Tekstflagg,
  tab,
} from './tekst';
import { tekstutklipp } from './tekstutklipp';

const OVERSKRIFTER: Record<string, Tekststil> = {
  '#': 'overskrift1',
  '##': 'overskrift2',
  '###': 'overskrift3',
};

const attributter = (state: EditorState) =>
  state.selection.$from.parent.attrs as Avsnittsattributter;

/** Tegn først i vanlig brødtekst som gjør avsnittet om til noe annet. */
const avsnittsregel = (monster: RegExp, nye: (treff: string) => Avsnittsattributter) =>
  new InputRule(monster, (state, treff, fra, til) => {
    const { stil, liste } = attributter(state);
    if (stil !== 'brodtekst' || liste) return null;
    const pos = state.doc.resolve(fra).before();
    return state.tr.delete(fra, til).setNodeMarkup(pos, null, nye(treff[1] ?? ''));
  });

const listeregel = (monster: RegExp, type: Listetype) =>
  avsnittsregel(monster, () => ({ stil: 'brodtekst', liste: { type, niva: 0 } }));

/** Tekst mellom to like skilletegn, for eksempel **fet**. Mellomrom innenfor gir ingen treff. */
function merkeregel(skille: string, navn: Tekstflagg) {
  const t = skille.replace(/[*]/g, '\\$&');
  const ikke = skille[0] === '*' ? '*' : skille[0];
  const monster = new RegExp(
    `(?:^|[\\s(«"])(${t})([^\\s${ikke}](?:[^${ikke}]*[^\\s${ikke}])?)${t}$`,
  );
  return new InputRule(monster, (state, treff, _fra, til) => {
    if (attributter(state).stil === 'kode') return null;
    const innhold = treff[2] ?? '';
    // Det siste tegnet er ikke satt inn i dokumentet ennå.
    const slutt = til - (skille.length - 1);
    const start = slutt - innhold.length;
    const merke = skjema.marks[navn].create();
    return state.tr
      .addMark(start, slutt, merke)
      .delete(slutt, til)
      .delete(start - skille.length, start)
      .removeStoredMark(merke);
  });
}

const skriveregler = inputRules({
  rules: [
    avsnittsregel(/^(#{1,3})\s$/, (tegn) => ({
      stil: OVERSKRIFTER[tegn] ?? 'brodtekst',
      liste: null,
    })),
    avsnittsregel(/^```$/, () => ({ stil: 'kode', liste: null })),
    listeregel(/^[-*•]\s$/, 'punkt'),
    listeregel(/^1[.)]\s$/, 'nummer'),
    merkeregel('**', 'fet'),
    merkeregel('*', 'kursiv'),
    merkeregel('~~', 'gjennomstreket'),
    merkeregel('`', 'kode'),
  ],
});

/** Reglene for skriving i avsnitt, lister og kode. */
export const tekstregler: readonly Plugin[] = [
  skriveregler,
  tekstutklipp,
  keymap({
    Enter: chainCommands(enterIListe, enterIKode),
    // Rett etter at «- » ble en liste, gir Backspace tegnene tilbake.
    Backspace: chainCommands(undoInputRule, slettBakoverVedStart),
    Tab: tab(1),
    'Shift-Tab': tab(-1),
  }),
];
