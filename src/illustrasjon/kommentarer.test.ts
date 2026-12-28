import { NodeSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { nyIllustrasjon } from '../dokument/lag';
import type { Dokument, Kommentar } from '../dokument/skjema';
import { angre, gjorOm } from '../redigering/historikk';
import { Redaktor } from '../redigering/redaktor';
import { testmaaler } from '../test/fonter';
import { TESTBILDE, testdokument } from '../test/testdokument';
import { flytt, settInn, skrivTekst, slett, velgObjekt } from './handlinger';
import { flyttKommentar, plasserKommentar, skrivINabo, slettOgGaaTilbake } from './kommentarer';
import { tegnetilstand, tegningAv } from './tilstand';

const kommentar = (id: string, x: number): Kommentar => ({
  id,
  punkt: { x, y: 100 },
  tekst: `Tekst ${id}`,
  farge: '#D8127D',
});

/** Utsnittet går fra 200 til 1200, så «skjult» er skåret bort og finnes ikke i listen. */
function lag() {
  const dokument: Dokument = {
    ...testdokument,
    blokker: [
      { type: 'tekst', stil: 'brodtekst', liste: null, innhold: [{ tekst: 'Over' }] },
      {
        ...nyIllustrasjon(TESTBILDE.id, TESTBILDE.storrelse),
        id: 'ill',
        beskjaering: { x: 200, y: 0, bredde: 1000, hoyde: 900 },
        kommentarer: [
          kommentar('a', 300),
          kommentar('skjult', 100),
          kommentar('b', 500),
          kommentar('c', 700),
        ],
      },
    ],
  };
  const redaktor = new Redaktor(
    {
      maaler: testmaaler,
      hentOriginal: async () => new Blob(),
      bildeadresse: (id) => id,
      leggTilBilde: async () => TESTBILDE,
      utvidelser: [tegnetilstand(testmaaler)],
    },
    dokument,
  );
  const alle = () => {
    const ill = redaktor.avledet.innhold.blokker.find((b) => b.type === 'illustrasjon');
    if (ill?.type !== 'illustrasjon') throw new Error('Mangler bildet');
    return ill.kommentarer;
  };
  return {
    redaktor,
    alle,
    ider: () => alle().map((k) => k.id),
    numre: () => Object.fromEntries(redaktor.avledet.nummerering.kommentarer),
    valgt: () => tegningAv(redaktor.tilstand).valgt,
    gjor: (...k: Parameters<Redaktor['utfor']>[0][]) => k.map((en) => redaktor.utfor(en)),
  };
}

describe('rekkefølgen i kommentarlisten', () => {
  it('går forbi det som er skåret bort, og stopper ytterst', () => {
    const { gjor, ider, numre } = lag();
    expect(numre()).toEqual({ a: 1, b: 2, c: 3 });
    expect(gjor(velgObjekt('ill', 'b'), flyttKommentar(-1))).toEqual([true, true]);
    expect(ider()).toEqual(['b', 'a', 'skjult', 'c']);
    expect(numre()).toEqual({ b: 1, a: 2, c: 3 });
    expect(gjor(flyttKommentar(-1))).toEqual([false]);

    gjor(flyttKommentar(1), flyttKommentar(1));
    expect(numre()).toEqual({ a: 1, c: 2, b: 3 });
    expect(gjor(flyttKommentar(1))).toEqual([false]);
  });

  it('endres når en kommentar slippes et annet sted, også sist', () => {
    const { gjor, ider, valgt } = lag();
    gjor(plasserKommentar('ill', 'c', 'a'));
    expect(ider()).toEqual(['c', 'a', 'skjult', 'b']);
    expect(valgt()).toBe('c');
    gjor(plasserKommentar('ill', 'a', null));
    expect(ider()).toEqual(['c', 'skjult', 'b', 'a']);
    expect(gjor(plasserKommentar('ill', 'finnes ikke', null))).toEqual([false]);
  });
});

describe('fra kommentar til kommentar', () => {
  it('går til naboen i listen, ikke til en som er skåret bort', () => {
    const { gjor, valgt } = lag();
    gjor(velgObjekt('ill', 'a'), skrivINabo(1));
    expect(valgt()).toBe('b');
    gjor(skrivINabo(-1));
    expect(valgt()).toBe('a');
    expect(gjor(skrivINabo(-1))).toEqual([false]);
  });

  it('sletter paret og fortsetter i kommentaren over', () => {
    const { gjor, ider, valgt } = lag();
    gjor(velgObjekt('ill', 'b'), slettOgGaaTilbake);
    expect(ider()).toEqual(['a', 'skjult', 'c']);
    expect(valgt()).toBe('a');
  });
});

describe('markøren', () => {
  it('kan ikke flyttes ut av det synlige bildet', () => {
    const { gjor, alle } = lag();
    gjor(velgObjekt('ill', 'a'), flytt(-500, -500));
    expect(alle()[0]?.punkt).toEqual({ x: 200, y: 0 });
    gjor(flytt(5000, 5000));
    expect(alle()[0]).toMatchObject({ punkt: { x: 1200, y: 900 }, tekst: 'Tekst a' });
  });

  it('settes, forklares, slettes og angres med bildet valgt hele veien', () => {
    const { redaktor, gjor, ider, alle } = lag();
    const erValgt = () => redaktor.tilstand.selection instanceof NodeSelection;
    gjor(
      settInn('ill', { ...kommentar('ny', 900), tekst: '', type: 'kommentar' }),
      skrivTekst('Hei'),
      slett,
    );
    expect(ider()).toEqual(['a', 'skjult', 'b', 'c']);
    const steg = () => [alle()[4]?.tekst, erValgt()];
    const historie = [angre, angre, angre, gjorOm, gjorOm, gjorOm].map((k) => {
      gjor(k);
      return steg();
    });
    expect(historie).toEqual([
      ['Hei', true],
      ['', true],
      [undefined, true],
      ['', true],
      ['Hei', true],
      [undefined, true],
    ]);
    // Bare det som finnes i skjemaet, blir med i dokumentet.
    gjor(angre);
    expect(Object.keys(alle()[4] ?? {}).sort()).toEqual(['farge', 'id', 'punkt', 'tekst']);
  });
});
