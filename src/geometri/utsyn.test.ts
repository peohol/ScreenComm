import { describe, expect, it } from 'vitest';
import { plasser, punktTil, zoomRundt } from './avbildning';
import { lupeplass } from './lupeplass';
import { erUtenfor, holdInne, nesteTrinn, synligDel, tilpasset, vis } from './utsyn';

const ramme = { x: 200, y: 100, bredde: 1200, hoyde: 700 };
const flate = { bredde: 1248, hoyde: 780 };

describe('utsynet i den store flaten', () => {
  it('tilpasser hele rammen, midt i plassen under tilbakeknappen', () => {
    // 1248 - 2 × 24 = 1200 i bredden og 780 - 56 - 24 = 700 i høyden: nøyaktig 1:1.
    const a = tilpasset(ramme, flate);
    expect(a.skala).toBe(1);
    expect(punktTil(a, { x: 200, y: 100 })).toEqual({ x: 24, y: 56 });
    // Halvparten så bred flate: bredden bestemmer, og luften fordeles over og under.
    const smal = tilpasset(ramme, { bredde: 648, hoyde: 780 });
    expect(smal.skala).toBe(0.5);
    expect(punktTil(smal, { x: 200, y: 100 })).toEqual({ x: 24, y: 56 + 175 });
  });

  it('forstørrer ikke små bilder mer enn tre ganger', () => {
    expect(tilpasset({ x: 0, y: 0, bredde: 40, hoyde: 20 }, flate).skala).toBe(3);
  });

  it('viser riktig del av kilden etter zoom rundt et punkt', () => {
    const a = zoomRundt(tilpasset(ramme, flate), { x: 824, y: 456 }, 4);
    // (824, 456) i flaten er (1000, 500) i kilden, og står i ro.
    expect(punktTil(a, { x: 1000, y: 500 })).toEqual({ x: 824, y: 456 });
    expect(synligDel(a, flate)).toEqual({ x: 794, y: 386, bredde: 312, hoyde: 195 });
  });

  it('lar bildet aldri forsvinne ut av flaten', () => {
    const a = holdInne(plasser(ramme, 1, { x: 5000, y: -5000 }), ramme, flate);
    // 64 piksler står igjen: ved høyre kant, og ved overkanten.
    expect(punktTil(a, { x: 200, y: 800 })).toEqual({ x: 1248 - 64, y: 64 });
    const inne = plasser(ramme, 1, { x: 100, y: -200 });
    expect(holdInne(inne, ramme, flate)).toEqual(inne);
  });

  it('flytter bare så langt som trengs for å vise noe', () => {
    const a = plasser({ x: 0, y: 0 }, 2);
    expect(vis(a, { x: 50, y: 50, bredde: 100, hoyde: 100 }, flate, 24)).toEqual(a);
    const r = { x: 700, y: 50, bredde: 100, hoyde: 100 };
    expect(erUtenfor(a, r, flate)).toBe(true);
    // Høyre kant er 1600 på skjermen og skal til 1248 - 24.
    expect(vis(a, r, flate, 24)).toEqual({ skala: 2, dx: 1224 - 1600, dy: 0 });
    expect(erUtenfor(a, { x: 624.5, y: 5, bredde: 0, hoyde: 0 }, flate)).toBe(true);
    expect(erUtenfor(a, { x: 623, y: 5, bredde: 0, hoyde: 0 }, flate)).toBe(false);
  });

  it('går til nærmeste zoomtrinn', () => {
    expect(nesteTrinn(0.62, 1)).toBe(0.75);
    expect(nesteTrinn(0.75, -1)).toBe(0.5);
    expect(nesteTrinn(32, 1)).toBeUndefined();
  });
});

describe('plassen til lupen', () => {
  const skjerm = { x: 0, y: 44, bredde: 1000, hoyde: 700 };
  const [radius, avstand] = [76, 20];

  it('dekker aldri det som pekes på, og er alltid helt inne i flaten', () => {
    for (let x = 0; x <= 1000; x += 50) {
      for (let y = 44; y <= 744; y += 50) {
        for (const finger of [false, true]) {
          const { midt } = lupeplass({ x, y }, skjerm, radius, avstand, { finger });
          expect(Math.hypot(midt.x - x, midt.y - y)).toBeGreaterThan(radius);
          expect(midt.x).toBeGreaterThanOrEqual(radius);
          expect(midt.x).toBeLessThanOrEqual(1000 - radius);
          expect(midt.y).toBeGreaterThanOrEqual(44 + radius);
          expect(midt.y).toBeLessThanOrEqual(744 - radius);
        }
      }
    }
  });

  it('ligger på motsatt side av det som tegnes, og over fingeren', () => {
    const ved = { x: 500, y: 400 };
    // Streken kommer ovenfra fra høyre.
    const fraHoyre = lupeplass(ved, skjerm, radius, avstand, { fra: { x: 800, y: 100 } });
    expect(fraHoyre.midt.x < 500 || fraHoyre.midt.y > 400).toBe(true);
    const finger = lupeplass(ved, skjerm, radius, avstand, {
      fra: { x: 500, y: 100 },
      finger: true,
    });
    expect(finger.midt.y).toBeLessThanOrEqual(400);
  });

  it('hopper ikke frem og tilbake mellom to like gode sider', () => {
    let forrige: number | undefined;
    const retninger = new Set<number>();
    for (let i = 0; i < 40; i++) {
      const ved = { x: 500 + (i % 2), y: 400 - (i % 2) };
      const sted = lupeplass(ved, skjerm, radius, avstand, {
        fra: { x: 500, y: 200 + (i % 3) },
        ...(forrige !== undefined && { forrige }),
      });
      forrige = sted.retning;
      retninger.add(sted.retning);
    }
    expect(retninger.size).toBe(1);
  });
});
