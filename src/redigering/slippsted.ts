import type { EditorView } from 'prosemirror-view';

export interface Grense {
  /** Posisjonen mellom to blokker. */
  pos: number;
  /** Der grensen ligger på skjermen. */
  y: number;
  venstre: number;
  bredde: number;
}

/** Blokker som ligger lenger fra hverandre enn dette på skjermen, har et arkskille mellom seg. */
const ARKSKILLE = 48;
const LUFT = 6;

/** Grensen mellom to blokker som er nærmest en høyde på skjermen. */
export function naermesteGrense(visning: EditorView, y: number): Grense | null {
  let best: Grense | null = null;
  const vurder = (pos: number, sted: number, { left, width }: DOMRect) => {
    if (best && Math.abs(best.y - y) <= Math.abs(sted - y)) return;
    best = { pos, y: sted, venstre: left, bredde: width };
  };
  let over: DOMRect | null = null;
  visning.state.doc.forEach((_, pos) => {
    const dom = visning.nodeDOM(pos);
    if (!(dom instanceof HTMLElement)) return;
    const flate = dom.getBoundingClientRect();
    if (over && flate.top - over.bottom < ARKSKILLE) {
      vurder(pos, (over.bottom + flate.top) / 2, flate);
    } else {
      if (over) vurder(pos, over.bottom + LUFT, over);
      vurder(pos, flate.top - LUFT, flate);
    }
    over = flate;
  });
  if (over) vurder(visning.state.doc.content.size, (over as DOMRect).bottom + LUFT, over);
  return best;
}

/** Streken som viser hvor det som dras, havner. */
export class Slippmerke {
  #strek: HTMLElement | null = null;

  vis(grense: Grense | null) {
    if (!grense) return this.skjul();
    if (!this.#strek) {
      this.#strek = document.createElement('div');
      this.#strek.className = 'slippmerke';
      this.#strek.popover = 'manual';
      document.body.append(this.#strek);
      this.#strek.showPopover();
    }
    this.#strek.style.translate = `${grense.venstre}px ${grense.y}px`;
    this.#strek.style.width = `${grense.bredde}px`;
  }

  skjul() {
    this.#strek?.remove();
    this.#strek = null;
  }
}
