import { describe, expect, it } from 'vitest';
import { nyIllustrasjon } from '../dokument/lag';
import type { Illustrasjon, Rekt } from '../dokument/skjema';
import { erBeskaaret, flyttBeskjaering, heleBildet, medBeskjaering } from './beskjaering';

const bilde = (over: Partial<Illustrasjon> = {}): Illustrasjon => ({
  ...nyIllustrasjon('b', { bredde: 1600, hoyde: 900 }),
  ...over,
});
const rekt = (x: number, y: number, bredde: number, hoyde: number): Rekt => ({
  x,
  y,
  bredde,
  hoyde,
});

describe('beskjæring', () => {
  it('er hele piksler innenfor originalen', () => {
    const beskaaret = (r: Rekt) => medBeskjaering(bilde(), r).beskjaering;
    // Fra 10,4 til 110,8 blir 10 til 111.
    expect(beskaaret(rekt(10.4, 20, 100.4, 50))).toEqual(rekt(10, 20, 101, 50));
    expect(beskaaret(rekt(-50, 800, 200, 300))).toEqual(rekt(0, 800, 150, 100));
  });

  it('kan ikke bli så liten at den forsvinner', () => {
    const beskaaret = (r: Rekt) => medBeskjaering(bilde(), r).beskjaering;
    expect(beskaaret(rekt(1599, 500, 1, 0))).toEqual(rekt(1592, 500, 8, 8));
    const lite = bilde({ kildestorrelse: { bredde: 4, hoyde: 4 } });
    expect(medBeskjaering(lite, rekt(2, 2, 1, 1)).beskjaering).toEqual(rekt(0, 0, 4, 4));
  });

  it('forstørrer ikke det som blir igjen når størrelsen på arket er valgt', () => {
    // 1600 piksler vist med 600 blir 1200 piksler vist med 450.
    const utsnitt = rekt(200, 100, 1200, 700);
    expect(medBeskjaering(bilde({ visningsbredde: 600 }), utsnitt).visningsbredde).toBe(450);
    expect(medBeskjaering(bilde(), utsnitt).visningsbredde).toBeNull();
  });

  it('beholder størrelsen når den flyttes, og stopper ved kanten', () => {
    const ill = bilde({ beskjaering: rekt(200, 100, 1200, 700) });
    expect(flyttBeskjaering(ill, 50, -30).beskjaering).toEqual(rekt(250, 70, 1200, 700));
    expect(flyttBeskjaering(ill, 900, -900).beskjaering).toEqual(rekt(400, 0, 1200, 700));
  });

  it('gir det samme bildet når ingenting er endret', () => {
    const ill = bilde();
    expect(medBeskjaering(ill, heleBildet(ill))).toBe(ill);
    expect(erBeskaaret(ill)).toBe(false);
    expect(erBeskaaret(medBeskjaering(ill, rekt(0, 0, 1600, 899)))).toBe(true);
  });
});
