import { describe, expect, it } from 'vitest';
import { nyIllustrasjon, nyttDokument } from './lag';
import { Dokumentfeil, lesDokument } from './les';
import { listenumre, nummerer } from './nummerering';
import type { Blokk, Kommentar } from './skjema';

const kommentar = (id: string): Kommentar => ({
  id,
  punkt: { x: 1, y: 1 },
  tekst: id,
  farge: '#ff0000',
});
const bilde = (id: string, ...kommentarer: string[]): Blokk => ({
  ...nyIllustrasjon('b', { bredde: 100, hoyde: 100 }),
  id,
  kommentarer: kommentarer.map(kommentar),
});
const punkt = (type: 'punkt' | 'nummer', niva = 0): Blokk => ({
  type: 'tekst',
  stil: 'brodtekst',
  liste: { type, niva },
  innhold: [],
});
const avsnitt: Blokk = { type: 'tekst', stil: 'brodtekst', liste: null, innhold: [] };

describe('lesDokument', () => {
  it('godtar et nytt dokument etter lagring som JSON', () => {
    const dokument = { ...nyttDokument(), blokker: [bilde('i', 'k')] };
    expect(lesDokument(JSON.parse(JSON.stringify(dokument)))).toEqual(dokument);
  });

  it.each([
    ['ukjent felt', { skript: 'x' }],
    ['ukjent blokktype', { blokker: [{ type: 'html', html: '<b>' }] }],
    ['like id-er', { blokker: [bilde('i', 'k'), bilde('j', 'k')] }],
    ['manglende id', { id: '' }],
    [
      'beskjæring utenfor bildet',
      { blokker: [{ ...bilde('i'), beskjaering: { x: 0, y: 0, bredde: 101, hoyde: 50 } }] },
    ],
  ])('avviser %s', (_, endring) => {
    expect(() => lesDokument({ ...nyttDokument(), ...endring })).toThrow(Dokumentfeil);
  });

  it('skiller nyere format fra skadet innhold', () => {
    const arsak = (data: unknown) => {
      try {
        lesDokument(data);
      } catch (feil) {
        return (feil as Dokumentfeil).arsak;
      }
    };
    expect(arsak({ ...nyttDokument(), format: 2 })).toBe('nyere-format');
    expect(arsak(null)).toBe('ugyldig');
  });
});

describe('nummerering', () => {
  it('følger dokumentrekkefølgen gjennom hele dokumentet', () => {
    const a = bilde('a', 'k1', 'k2');
    const b = bilde('b', 'k3');
    expect([...nummerer([a, avsnitt, b]).kommentarer]).toEqual([
      ['k1', 1],
      ['k2', 2],
      ['k3', 3],
    ]);
    expect([...nummerer([b, a]).kommentarer]).toEqual([
      ['k3', 1],
      ['k1', 2],
      ['k2', 3],
    ]);
    expect([...nummerer([b, a]).bilder]).toEqual([
      ['b', 1],
      ['a', 2],
    ]);
  });

  it('teller lister forbi skjermbilder, og på nytt etter vanlig tekst', () => {
    const blokker = [
      punkt('nummer'),
      bilde('a'),
      punkt('nummer'),
      punkt('nummer', 1),
      punkt('nummer'),
      punkt('nummer', 1),
      avsnitt,
      punkt('nummer'),
    ];
    expect([...listenumre(blokker)]).toEqual([
      [0, 1],
      [2, 2],
      [3, 1],
      [4, 3],
      [5, 1],
      [7, 1],
    ]);
  });
});
