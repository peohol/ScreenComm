import type { Command } from 'prosemirror-state';
import { angre, gjorOm } from '../redigering/historikk';

/**
 * Angre og gjør om i et skrivefelt gjelder hele dokumentet, ikke bare feltet. Gir handlingen, eller
 * null når hendelsen er noe annet. Ta imot begge slags hendelser: nettleserens meny og telefonen
 * bruker ikke tastaturet.
 */
export function angring(
  hendelse: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey'> | InputEvent,
): Command | null {
  if ('inputType' in hendelse) {
    if (hendelse.inputType === 'historyUndo') return angre;
    return hendelse.inputType === 'historyRedo' ? gjorOm : null;
  }
  if (!hendelse.ctrlKey && !hendelse.metaKey) return null;
  const tast = hendelse.key.toLowerCase();
  if (tast === 'z') return hendelse.shiftKey ? gjorOm : angre;
  return tast === 'y' ? gjorOm : null;
}

/** Om fokus går et sted der brukeren fortsatt arbeider med det samme, som et valg av farge. */
export const forlaterSkriving = (til: EventTarget | null): boolean =>
  document.hasFocus() &&
  !(til instanceof Element && til.closest('[role="toolbar"], .sprettflate, .tegneflate'));
