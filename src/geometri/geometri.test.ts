import { describe, expect, it } from 'vitest';
import { nyIllustrasjon } from '../dokument/lag';
import type { Illustrasjon, Objekt, ObjektAv, Rekt } from '../dokument/skjema';
import { kjede, plasser, punktFra, punktTil, zoomRundt } from './avbildning';
import { pekerstart, pilform } from './former';
import { synligeIllustrasjoner, synligInnhold } from './innhold';
import { illustrasjonsplass } from './plass';
import { klippeflate, type Synlighet } from './synlighet';

// Forventede tall er regnet ut for hånd fra kravene i sak #1, ikke hentet fra koden.

const rekt = (x: number, y: number, bredde: number, hoyde: number): Rekt => ({
  x,
  y,
  bredde,
  hoyde,
});
const naer = (x: number, y: number) => ({ x: expect.closeTo(x, 6), y: expect.closeTo(y, 6) });
/** Synligheten i et dokument med bare denne illustrasjonen. */
const alene = (ill: Illustrasjon) => synligeIllustrasjoner([ill]).get(ill.id) as Synlighet;
const HELE = rekt(0, 0, 1600, 900);
const A4 = { bredde: 481, hoyde: 700 };

const tekstboks = (over: Partial<ObjektAv<'tekstboks'>> = {}): ObjektAv<'tekstboks'> => ({
  type: 'tekstboks',
  id: 'boks',
  plassertI: HELE,
  dekkevne: 1,
  rekt: rekt(0, 0, 100, 60),
  tekst: 'Større knapp',
  skriftstorrelse: 20,
  tekstfarge: '#000000',
  bakgrunn: null,
  ramme: null,
  hjorneradius: 0,
  pekerstrek: { farge: '#ff0000', tykkelse: 2 },
  pekere: [],
  ...over,
});
const frihand = (punkter: [number, number][]): ObjektAv<'frihand'> => ({
  type: 'frihand',
  id: 'strek',
  plassertI: HELE,
  dekkevne: 1,
  penn: 'penn',
  farge: '#ff0000',
  tykkelse: 2,
  punkter: punkter.map(([x, y]) => ({ x, y })),
});
const bilde = (endring: Partial<Illustrasjon> = {}): Illustrasjon => ({
  ...nyIllustrasjon('b', { bredde: 1600, hoyde: 900 }),
  ...endring,
});

describe('omregning', () => {
  const beskjaering = rekt(200, 100, 1200, 700);
  const tilVisning = plasser(beskjaering, 600 / beskjaering.bredde);

  it('treffer fasiten i sak #1', () => {
    expect(punktTil(tilVisning, { x: 1000, y: 500 })).toEqual(naer(400, 200));
  });

  it('holder punktet fast gjennom zoom, panorering og pikseltetthet', () => {
    const skjerm = kjede(kjede(tilVisning, { skala: 2.5, dx: -130, dy: 47 }), {
      skala: 2,
      dx: 0,
      dy: 0,
    });
    const pa = punktTil(skjerm, { x: 1000, y: 500 });
    expect(pa).toEqual(naer((400 * 2.5 - 130) * 2, (200 * 2.5 + 47) * 2));
    expect(punktFra(skjerm, pa)).toEqual(naer(1000, 500));
  });

  it('zoomer rundt pekeren', () => {
    const fast = { x: 400, y: 200 };
    const etter = zoomRundt(tilVisning, fast, 3);
    expect(punktTil(etter, { x: 1000, y: 500 })).toEqual(naer(400, 200));
    expect(etter.skala).toBe(3);
  });
});

describe('peker fra boks', () => {
  const boks = rekt(0, 0, 100, 60);

  it('starter på boksranden', () => {
    expect(pekerstart(boks, 0, { x: 200, y: 30 })).toEqual(naer(100, 30));
    // Fra (50, 30) mot (110, 90): 45 grader, treffer underkanten først.
    expect(pekerstart(boks, 0, { x: 110, y: 90 })).toEqual(naer(80, 60));
  });

  it('følger avrundede hjørner', () => {
    // Kvadrat med radius lik halve siden er en sirkel med radius 50.
    const start = pekerstart(rekt(0, 0, 100, 100), 50, { x: 150, y: 150 });
    const d = 50 * Math.SQRT1_2;
    expect(start).toEqual(naer(50 + d, 50 + d));
  });

  it('skjules når målet er i boksen eller på sentrum', () => {
    expect(pekerstart(boks, 0, { x: 60, y: 40 })).toBeNull();
    expect(pekerstart(boks, 0, { x: 50, y: 30 })).toBeNull();
  });
});

describe('pil', () => {
  it('har spissen nøyaktig i målet og kortere strek', () => {
    const { til, spisser } = pilform({ x: 0, y: 0 }, { x: 100, y: 0 }, 'slutt', 2);
    expect(spisser).toHaveLength(1);
    expect(spisser[0]?.[0]).toEqual({ x: 100, y: 0 });
    expect(til.x).toBeLessThan(100);
  });
});

describe('beskjæring', () => {
  const beskjaering = rekt(200, 100, 1200, 700);
  const linje = (fraX: number, tilX: number): Objekt => ({
    type: 'linje',
    id: 'pil',
    plassertI: HELE,
    dekkevne: 1,
    farge: '#ff0000',
    tykkelse: 4,
    spisser: 'slutt',
    fra: { x: fraX, y: 300 },
    til: { x: tilX, y: 300 },
  });

  it('skjuler kommentarer og piler med bortskåret mål, uten å endre arbeidsdokumentet', () => {
    const ill = bilde({
      beskjaering,
      objekter: [linje(600, 100)],
      kommentarer: [
        { id: 'k1', punkt: { x: 50, y: 50 }, tekst: 'borte', farge: '#ff0000' },
        { id: 'k2', punkt: { x: 300, y: 300 }, tekst: 'synlig', farge: '#ff0000' },
      ],
    });
    const kopi = structuredClone(ill);
    const { synlig, skjult } = alene(ill);
    expect(synlig.objekter).toEqual([]);
    expect(synlig.kommentarer.map((k) => k.id)).toEqual(['k2']);
    expect([...skjult]).toEqual([
      ['pil', 'beskaaret'],
      ['k1', 'beskaaret'],
    ]);
    expect(ill).toEqual(kopi);
  });

  it('skiller tilsiktet utvendig boks fra boks med bortskåret mål', () => {
    const utvendig = tekstboks({ rekt: rekt(-300, 0, 100, 60) });
    const peker = { id: 'p', maal: { x: 10, y: 10 } };
    const synlige = (o: Objekt) => alene(bilde({ beskjaering, objekter: [o] })).synlig.objekter;
    expect(synlige(utvendig)).toHaveLength(1);
    expect(synlige({ ...utvendig, pekere: [peker] })).toHaveLength(0);
    expect(synlige(tekstboks())).toHaveLength(0);
  });

  it('fjerner en ramme over bildekanten når kanten skjæres bort', () => {
    // Eksemplet fra kontrollen av PR 4: strekbredden stikker én piksel utenfor høyre kant.
    const ramme: Objekt = {
      type: 'rektangel',
      id: 'r',
      plassertI: HELE,
      dekkevne: 1,
      farge: '#ff0000',
      tykkelse: 4,
      hjorneradius: 0,
      fyll: null,
      rekt: rekt(1400, 1, 199, 60),
    };
    const hel = alene(bilde({ objekter: [ramme] })).synlig;
    expect(illustrasjonsplass(hel, A4).ramme).toEqual(rekt(0, -1, 1601, 901));

    const nede = bilde({ beskjaering: rekt(0, 300, 800, 500), objekter: [ramme] });
    expect(alene(nede).synlig.objekter).toEqual([]);

    // Skjæres den på midten, stopper den ved kanten i stedet for å utvide illustrasjonen.
    const midt = alene(bilde({ beskjaering: rekt(0, 0, 1500, 900), objekter: [ramme] })).synlig;
    expect(midt.objekter).toHaveLength(1);
    expect(illustrasjonsplass(midt, A4).ramme).toEqual(rekt(0, -1, 1500, 901));
  });

  it('viser en pil utenfra hel så lenge målet er synlig', () => {
    const pil = linje(1900, 1000);
    const { synlig } = alene(bilde({ beskjaering, objekter: [pil] }));
    expect(synlig.objekter).toEqual([pil]);
    expect(klippeflate(pil, beskjaering)).toBeNull();
  });

  it('fjerner koordinatene til bortskårne deler av en frihåndsstrek', () => {
    const strek = frihand([
      [100, 50],
      [700, 50],
      [900, 50],
      [950, 50],
      [1000, 50],
    ]);
    const { synlig, skjult } = alene(
      bilde({ beskjaering: rekt(0, 0, 800, 900), objekter: [strek] }),
    );
    // Halve strekbredden (1) følger med, så streken er hel helt ut til kanten.
    expect(synlig.objekter).toMatchObject([
      {
        punkter: [
          { x: 100, y: 50 },
          { x: 700, y: 50 },
          { x: 801, y: 50 },
        ],
      },
    ]);
    expect(skjult.get('strek')).toBe('beskaaret');
  });

  it('viser bare tillatt del av et detaljutsnitt', () => {
    const utsnitt: Objekt = {
      type: 'utsnitt',
      id: 'u',
      plassertI: HELE,
      dekkevne: 1,
      kilde: rekt(100, 200, 200, 100),
      maal: rekt(2000, 0, 800, 400),
      ramme: { farge: '#000000', tykkelse: 2 },
      forbindelse: true,
    };
    const [synlig] = alene(bilde({ beskjaering, objekter: [utsnitt] })).synlig.objekter;
    expect(synlig).toMatchObject({
      kilde: rekt(200, 200, 100, 100),
      maal: rekt(2400, 0, 400, 400),
    });
  });
});

describe('sladding', () => {
  const sladd: Objekt = { type: 'sladd', id: 's', rekt: rekt(100, 0, 100, 100) };

  it('fjerner koordinatene til frihåndsstreker under sladden', () => {
    const strek = frihand([
      [0, 50],
      [120, 50],
      [180, 50],
      [300, 50],
    ]);
    const deler = alene(bilde({ objekter: [strek, sladd] })).synlig.objekter.filter(
      (o) => o.type === 'frihand',
    );
    // Strekbredde 2 gir én piksel margin rundt sladden.
    expect(deler.map((d) => d.punkter)).toEqual([
      [naer(0, 50), naer(99, 50)],
      [naer(201, 50), naer(300, 50)],
    ]);
  });

  it('lar en sirkel rundt sladden være urørt', () => {
    const sirkel = frihand([
      [50, -50],
      [250, -50],
      [250, 150],
      [50, 150],
      [50, -50],
    ]);
    const { synlig, skjult } = alene(bilde({ objekter: [sirkel, sladd] }));
    expect(synlig.objekter[0]).toBe(sirkel);
    expect(skjult.size).toBe(0);
  });

  it('utelater detaljutsnitt der sladden legges oppå visningen', () => {
    const utsnitt: Objekt = {
      type: 'utsnitt',
      id: 'u',
      plassertI: HELE,
      dekkevne: 1,
      kilde: rekt(800, 500, 50, 50),
      maal: rekt(150, 50, 200, 200),
      ramme: { farge: '#000000', tykkelse: 2 },
      forbindelse: false,
    };
    const { synlig, skjult } = alene(bilde({ objekter: [utsnitt, sladd] }));
    expect(synlig.objekter).toEqual([sladd]);
    expect(skjult.get('u')).toBe('sladdet');
  });

  it('utelater tekstbokser som treffes', () => {
    const { synlig, skjult } = alene(
      bilde({ objekter: [tekstboks({ rekt: rekt(50, 0, 100, 60) }), sladd] }),
    );
    expect(synlig.objekter).toEqual([sladd]);
    expect(skjult.get('boks')).toBe('sladdet');
  });

  it('gjelder tekstbokser og streker i alle visninger av samme bildekilde', () => {
    const boks = tekstboks({ rekt: rekt(50, 0, 100, 60) });
    const strek = frihand([
      [0, 50],
      [300, 50],
    ]);
    const a = { ...bilde({ objekter: [sladd] }), id: 'a' };
    const b = { ...bilde({ objekter: [boks, strek] }), id: 'b' };
    const annet = { ...b, id: 'annet', bildeId: 'et annet bilde' };

    const for_ = synligeIllustrasjoner([b, annet]).get('b');
    expect(for_?.synlig.objekter).toEqual([boks, strek]);

    // Illustrasjon b er samme objekt som før. Det huskede svaret gjelder ikke lenger.
    const etter = synligeIllustrasjoner([a, b, annet]);
    expect(etter.get('b')?.synlig.objekter).toMatchObject([
      { type: 'frihand', punkter: [naer(0, 50), naer(99, 50)] },
      { type: 'frihand', punkter: [naer(201, 50), naer(300, 50)] },
      sladd,
    ]);
    expect(etter.get('b')?.skjult.get('boks')).toBe('sladdet');
    // Det som deles, bygger på det samme.
    expect(synligInnhold({ blokker: [a, b] }).blokker[1]).toBe(etter.get('b')?.synlig);
    expect(etter.get('annet')?.synlig.objekter).toEqual([boks, strek]);
    // Uendret innhold gir samme objekt, så ombrytingen slipper å regne på nytt.
    expect(synligeIllustrasjoner([a, b, annet]).get('b')).toBe(etter.get('b'));
  });
});

describe('plass på arket', () => {
  it('fyller tekstbredden med låst sideforhold og viser små bilder i naturlig størrelse', () => {
    expect(illustrasjonsplass(bilde(), A4)).toMatchObject({
      bredde: expect.closeTo(481),
      hoyde: expect.closeTo((481 * 900) / 1600),
    });
    const liten = nyIllustrasjon('b', { bredde: 200, hoyde: 100 });
    expect(illustrasjonsplass(liten, A4)).toMatchObject({ bredde: 150, hoyde: 75 });
  });

  it('holder utvendige bokser innenfor arket', () => {
    const boks = tekstboks({ rekt: rekt(1700, 0, 400, 60) });
    const plass = illustrasjonsplass(bilde({ objekter: [boks] }), A4);
    expect(plass.ramme).toEqual(rekt(0, 0, 2100, 900));
    expect(plass.bredde).toBeCloseTo(481);
    expect(punktTil(plass.tilArk, { x: 2100, y: 0 }).x).toBeCloseTo(481);
  });

  it('krymper et høyt bilde til arkhøyden', () => {
    const hoyt = nyIllustrasjon('b', { bredde: 400, hoyde: 4000 });
    expect(illustrasjonsplass(hoyt, A4).hoyde).toBeCloseTo(700);
  });
});
