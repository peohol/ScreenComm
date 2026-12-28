/** Samme avgjørelse som prosemirror-keymap tar for `Mod`. */
export const erMac = /Mac|iP(hone|[oa]d)/.test(globalThis.navigator?.platform ?? '');

const NAVN: Record<string, string> = {
  Enter: 'Enter',
  Escape: 'Esc',
  ArrowUp: 'Pil opp',
  ArrowDown: 'Pil ned',
  ArrowLeft: 'Pil venstre',
  ArrowRight: 'Pil høyre',
  ' ': 'Mellomrom',
};
const MACTEGN: Record<string, string> = {
  Enter: '↩',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

function del(snarvei: string, mac: boolean) {
  const deler = snarvei.split(/-(?!$)/);
  const tast = deler.pop() ?? '';
  const har = (navn: string) => deler.includes(navn);
  return {
    tast,
    ctrl: har('Ctrl') || (har('Mod') && !mac),
    alt: har('Alt'),
    shift: har('Shift'),
    meta: har('Meta') || (har('Mod') && mac),
  };
}

const stor = (tast: string) => (tast.length === 1 ? tast.toUpperCase() : tast);

/** Snarveien slik den står på tastaturet: «Ctrl+Shift+Z», eller «⇧⌘Z» på Mac. */
export function visSnarvei(snarvei: string, mac = erMac): string {
  const { tast, ctrl, alt, shift, meta } = del(snarvei, mac);
  if (mac) {
    const tegn = `${ctrl ? '⌃' : ''}${alt ? '⌥' : ''}${shift ? '⇧' : ''}${meta ? '⌘' : ''}`;
    return tegn + (MACTEGN[tast] ?? NAVN[tast] ?? stor(tast));
  }
  return [ctrl && 'Ctrl', alt && 'Alt', shift && 'Shift', NAVN[tast] ?? stor(tast)]
    .filter(Boolean)
    .join('+');
}

/** Til aria-keyshortcuts, som har faste engelske navn. */
export function ariaSnarvei(snarvei: string, mac = erMac): string {
  const { tast, ctrl, alt, shift, meta } = del(snarvei, mac);
  return [
    ctrl && 'Control',
    alt && 'Alt',
    shift && 'Shift',
    meta && 'Meta',
    tast === ' ' ? 'Space' : stor(tast),
  ]
    .filter(Boolean)
    .join('+');
}
