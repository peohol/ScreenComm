import { expect, it } from 'vitest';
import { flytterUtsnittet, kantVed } from './gest';

const utsnitt = { x: 200, y: 100, bredde: 600, hoyde: 300 };
const kant = (x: number, y: number, r = utsnitt) => kantVed(r, { x, y }, 10)?.id ?? null;

it('finner kanten eller hjørnet langs hele rammen', () => {
  expect(kant(195, 150)).toBe('v');
  expect(kant(809, 390)).toBe('so');
  expect(kant(500, 92)).toBe('n');
  expect(kant(792, 250)).toBe('o');
  expect(kant(205, 395)).toBe('sv');
  // Midt i, og mer enn marginen utenfor.
  expect(kant(500, 250)).toBeNull();
  expect(kant(189, 150)).toBeNull();
});

it('lar et lite utsnitt ha plass i midten til å bli flyttet', () => {
  const lite = { x: 200, y: 100, bredde: 12, hoyde: 12 };
  expect(kant(206, 106, lite)).toBeNull();
  expect(kant(203, 106, lite)).toBe('v');
});

it('flytter bare et bilde som er beskåret', () => {
  const ill = {
    type: 'illustrasjon' as const,
    id: 'i',
    bildeId: 'b',
    kildestorrelse: { bredde: 1600, hoyde: 900 },
    beskjaering: utsnitt,
    visningsbredde: null,
    objekter: [],
    kommentarer: [],
  };
  expect(flytterUtsnittet(ill, { x: 500, y: 250 })).toBe(true);
  expect(flytterUtsnittet(ill, { x: 100, y: 250 })).toBe(false);
  const helt = { ...ill, beskjaering: { x: 0, y: 0, bredde: 1600, hoyde: 900 } };
  expect(flytterUtsnittet(helt, { x: 500, y: 250 })).toBe(false);
});
