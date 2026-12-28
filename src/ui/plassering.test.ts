import { describe, expect, it } from 'vitest';
import { ariaSnarvei, visSnarvei } from '../kommandoer/snarvei';
import { plasser, VED_OBJEKT } from './plassering';

const skjerm = { x: 0, y: 0, bredde: 1000, hoyde: 600 };
const meny = { bredde: 200, hoyde: 300 };

describe('plassering av menyer', () => {
  it('legger seg under knappen, og over når det ikke er plass under', () => {
    const knapp = { x: 100, y: 10, bredde: 32, hoyde: 32 };
    expect(plasser(knapp, meny, skjerm)).toEqual({ x: 100, y: 46 });
    expect(plasser({ ...knapp, y: 560 }, meny, skjerm)).toEqual({ x: 100, y: 256 });
  });

  it('holder seg innenfor kanten, også når tastaturet dekker nederst', () => {
    const knapp = { x: 950, y: 10, bredde: 32, hoyde: 32 };
    expect(plasser(knapp, meny, skjerm)).toEqual({ x: 792, y: 46 });
    const punkt = { x: 100, y: 350, bredde: 0, hoyde: 0 };
    expect(plasser(punkt, meny, { ...skjerm, hoyde: 400 })).toEqual({ x: 100, y: 46 });
  });

  it('dekker aldri objektet når det finnes plass ved siden av', () => {
    const objekt = { x: 300, y: 200, bredde: 400, hoyde: 200 };
    expect(plasser(objekt, meny, skjerm, VED_OBJEKT)).toEqual({ x: 704, y: 200 });
    expect(plasser({ ...objekt, x: 500 }, meny, skjerm, VED_OBJEKT)).toEqual({ x: 296, y: 200 });
  });

  it('dekker minst mulig når objektet fyller skjermen', () => {
    const objekt = { x: 100, y: 0, bredde: 900, hoyde: 600 };
    // Helt til venstre dekker menyen bare 108 av 200 piksler.
    expect(plasser(objekt, meny, skjerm, VED_OBJEKT)).toEqual({ x: 8, y: 8 });
  });
});

describe('snarveier', () => {
  it('vises slik de står på tastaturet', () => {
    expect(visSnarvei('Mod-Shift-z', false)).toBe('Ctrl+Shift+Z');
    expect(visSnarvei('Mod-Shift-z', true)).toBe('⇧⌘Z');
    expect(visSnarvei('Alt-ArrowUp', false)).toBe('Alt+Pil opp');
    expect(visSnarvei('Mod--', false)).toBe('Ctrl+-');
    expect(ariaSnarvei('Mod-Shift-z', true)).toBe('Shift+Meta+Z');
  });
});
