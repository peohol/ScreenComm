import type { Node } from 'prosemirror-model';
import type { NodeViewConstructor } from 'prosemirror-view';
import { erIllustrasjon, illustrasjonI } from '../redigering/skjema';

export interface Feste {
  id: string;
  sted: HTMLElement;
  valgt: boolean;
}

/**
 * Broen mellom ProseMirror og React. ProseMirror eier plassen i dokumentet, og React tegner
 * innholdet i den. Selve illustrasjonen leses fra redaktøren, så det finnes bare én kilde.
 */
export class Festelager {
  #fester: readonly Feste[] = [];
  readonly #lyttere = new Set<() => void>();

  readonly lytt = (lytter: () => void) => {
    this.#lyttere.add(lytter);
    return () => this.#lyttere.delete(lytter);
  };
  readonly hent = () => this.#fester;

  #sett(fester: readonly Feste[]) {
    this.#fester = fester;
    // ProseMirror kan være midt i en oppdatering. Vent til den er ferdig før React tegner.
    queueMicrotask(() => {
      for (const lytter of this.#lyttere) lytter();
    });
  }

  readonly lagVisning: NodeViewConstructor = (forste) => {
    const sted = document.createElement('figure');
    sted.contentEditable = 'false';
    const { id } = illustrasjonI(forste);
    this.#sett([...this.#fester, { id, sted, valgt: false }]);
    const velg = (valgt: boolean) =>
      this.#sett(this.#fester.map((f) => (f.sted === sted ? { ...f, valgt } : f)));
    return {
      dom: sted,
      update: (node: Node) => erIllustrasjon(node) && illustrasjonI(node).id === id,
      selectNode: () => velg(true),
      deselectNode: () => velg(false),
      // Skrivefelt og håndtak i illustrasjonen styrer sine egne hendelser.
      stopEvent: (e) => e.target instanceof Element && !!e.target.closest('[data-egne-hendelser]'),
      ignoreMutation: () => true,
      destroy: () => this.#sett(this.#fester.filter((f) => f.sted !== sted)),
    };
  };
}
