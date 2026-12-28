import { expect, it } from 'vitest';
import { nyIllustrasjon } from '../../dokument/lag';
import type { Redaktor } from '../../redigering/redaktor';
import { beskjaer, flytterUtsnittet, kantVed } from './gest';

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

const ill = {
  ...nyIllustrasjon('b', { bredde: 1600, hoyde: 900 }),
  beskjaering: utsnitt,
};

it('flytter bare et bilde som er beskåret', () => {
  expect(flytterUtsnittet(ill, { x: 500, y: 250 })).toBe(true);
  expect(flytterUtsnittet(ill, { x: 100, y: 250 })).toBe(false);
  const helt = { ...ill, beskjaering: { x: 0, y: 0, bredde: 1600, hoyde: 900 } };
  expect(flytterUtsnittet(helt, { x: 500, y: 250 })).toBe(false);
});

it('gir lupen kanten slik den blir', () => {
  const drag = (start: [number, number], til: [number, number], laast = false) => {
    const p = { x: start[0], y: start[1] };
    const gest = beskjaer({} as Redaktor, ill, kantVed(utsnitt, p, 10), p, 10);
    return gest.sikt?.([p, { x: til[0], y: til[1] }], laast);
  };
  // Tatt tak 4 utenfor høyre kant, som står i 800. Langs kanten følger lupen pekeren.
  expect(drag([804, 200], [704.4, 230])).toEqual({ x: 700, y: 230 });
  // Hjørnet stopper ved originalens kant.
  expect(drag([800, 400], [1700, 500])).toEqual({ x: 1600, y: 500 });
  // Et nytt utsnitt følger pekeren, også mens det er for lite til å gjelde.
  expect(drag([1000, 500], [1010, 505])).toEqual({ x: 1010, y: 505 });
  expect(drag([1000, 500], [1200.3, 700.2])).toEqual({ x: 1200, y: 700 });
  expect(drag([1000, 500], [1100, 700], true)).toEqual({ x: 1200, y: 700 });
  // Når hele utsnittet flyttes, er det ikke ett punkt å sikte med.
  expect(drag([500, 250], [600, 300])).toBeUndefined();
});
