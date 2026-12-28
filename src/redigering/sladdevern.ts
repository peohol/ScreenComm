import { isHistoryTransaction } from 'prosemirror-history';
import { Plugin } from 'prosemirror-state';
import type { Blokk, Illustrasjon } from '../dokument/skjema';
import { sladderPerBilde } from '../geometri/synlighet';
import { tilInnhold } from './omforming';
import { erIllustrasjon, illustrasjonI } from './skjema';

const illustrasjoner = (blokker: readonly Blokk[]): Illustrasjon[] =>
  blokker.filter((b) => b.type === 'illustrasjon');

/**
 * En sladd gjelder alle visninger av samme bilde, men er lagret på én av dem. Forsvinner den, går
 * sladden over til en visning som står igjen, i samme angretrinn. Dermed er det bare brukeren selv
 * som kan fjerne en sladd, ved å fjerne nettopp den.
 */
export const sladdevern = new Plugin({
  appendTransaction(transaksjoner, forrige, state) {
    // Angring går tilbake til et dokument der dette allerede er i orden.
    if (!transaksjoner.some((tr) => tr.docChanged) || transaksjoner.some(isHistoryTransaction)) {
      return null;
    }
    const { blokker } = tilInnhold(state.doc);
    const igjen = new Set(illustrasjoner(blokker).map((ill) => ill.id));
    const borte = illustrasjoner(tilInnhold(forrige.doc).blokker).filter((i) => !igjen.has(i.id));
    if (borte.length === 0) return null;

    const har = sladderPerBilde(blokker);
    const { tr } = state;
    for (const [bildeId, sladder] of sladderPerBilde(borte)) {
      const mangler = sladder.filter((s) => !har.get(bildeId)?.some(({ id }) => id === s.id));
      const pos = mangler.length > 0 ? finnVisning(bildeId) : null;
      if (pos === null) continue;
      const data = illustrasjonI(state.doc.nodeAt(pos) as Parameters<typeof illustrasjonI>[0]);
      tr.setNodeAttribute(pos, 'data', { ...data, objekter: [...mangler, ...data.objekter] });
    }
    return tr.docChanged ? tr : null;

    function finnVisning(bildeId: string): number | null {
      let funnet: number | null = null;
      state.doc.forEach((node, pos) => {
        if (erIllustrasjon(node) && illustrasjonI(node).bildeId === bildeId) funnet ??= pos;
      });
      return funnet;
    }
  },
});
