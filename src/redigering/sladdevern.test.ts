import { redo, undo } from 'prosemirror-history';
import { NodeSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import type { Illustrasjon } from '../dokument/skjema';
import { testmaaler } from '../test/fonter';
import { TESTBILDE, testdokument } from '../test/testdokument';
import { slettValgt } from './flytting';
import { finnIllustrasjon } from './historikk';
import { Redaktor } from './redaktor';

/** Testdokumentet viser samme bilde to ganger. Sladden er lagret på det første, `ill-1`. */
function lag() {
  const redaktor = new Redaktor(
    {
      maaler: testmaaler,
      hentOriginal: async () => new Blob(),
      bildeadresse: (id) => id,
      leggTilBilde: async () => TESTBILDE,
    },
    testdokument,
  );
  const slett = (id: string) => {
    redaktor.utfor((s, d) => {
      const pos = finnIllustrasjon(s, id)?.pos;
      if (pos === undefined) throw new Error(`Mangler ${id}`);
      d?.(s.tr.setSelection(NodeSelection.create(s.doc, pos)));
      return true;
    });
    redaktor.utfor(slettValgt);
  };
  /** Id-ene til sladdene på hver illustrasjon. */
  const sladder = () =>
    redaktor.avledet.innhold.blokker
      .filter((b): b is Illustrasjon => b.type === 'illustrasjon')
      .map((ill) => [ill.id, ...ill.objekter.filter((o) => o.type === 'sladd').map((o) => o.id)]);
  return { redaktor, slett, sladder };
}

describe('sladdevern', () => {
  it('flytter sladden til visningen som står igjen, i samme angretrinn', () => {
    const { redaktor, slett, sladder } = lag();
    const for_ = [['ill-1', 'sladd'], ['ill-2']];
    expect(sladder()).toEqual(for_);
    slett('ill-1');
    expect(sladder()).toEqual([['ill-2', 'sladd']]);
    redaktor.utfor(undo);
    expect(sladder()).toEqual(for_);
    redaktor.utfor(redo);
    expect(sladder()).toEqual([['ill-2', 'sladd']]);
  });

  it('gjør ingenting når visningen uten sladden slettes, eller den siste', () => {
    const { redaktor, slett, sladder } = lag();
    slett('ill-2');
    expect(sladder()).toEqual([['ill-1', 'sladd']]);
    slett('ill-1');
    expect(sladder()).toEqual([]);
    redaktor.utfor(undo);
    redaktor.utfor(undo);
    expect(sladder()).toEqual([['ill-1', 'sladd'], ['ill-2']]);
  });
});
