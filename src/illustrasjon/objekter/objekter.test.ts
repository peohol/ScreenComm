import { describe, expect, it } from 'vitest';
import { nyIllustrasjon } from '../../dokument/lag';
import type { Objekt, Punkt } from '../../dokument/skjema';
import { lesbarTekstfarge } from '../../gjengivelse/lesbarhet';
import { testmaaler } from '../../test/fonter';
import { jevnUt } from './frihand';
import { finnVerktoy, GRUNNUTSEENDE, reglerFor, VERKTOY } from './register';
import type { Markering, Tegnegrunnlag } from './regler';
import { medTekst, NY_PEKER, type Tekstboks } from './tekstboks';

const omgivelser = { punkt: 2, original: { bredde: 1600, hoyde: 900 }, maaler: testmaaler };
const grunnlag = (verktoy: string, laast = false): Tegnegrunnlag => ({
  ...omgivelser,
  id: 'ny',
  illustrasjon: nyIllustrasjon('b', { bredde: 1600, hoyde: 900 }),
  utseende: { ...GRUNNUTSEENDE, ...finnVerktoy(verktoy)?.standard },
  laast,
});
const tegn = (verktoy: string, punkter: [number, number][], laast = false): Markering | null => {
  const [forste, ...resten] = punkter.map(([x, y]): Punkt => ({ x, y }));
  return finnVerktoy(verktoy)?.lag([forste as Punkt, ...resten], grunnlag(verktoy, laast)) ?? null;
};
const boks = (over: Partial<Tekstboks> = {}): Tekstboks => {
  const ny = tegn('tekstboks-peker', [
    [100, 100],
    [400, 100],
  ]);
  if (ny?.type !== 'tekstboks') throw new Error('Mangler boks');
  return { ...ny, ...over };
};

describe('verktøyene', () => {
  it('tegner rektangler i alle retninger, og kvadrat med lås', () => {
    const rekt = { x: 100, y: 50, bredde: 200, hoyde: 80 };
    for (const [fra, til] of [
      [
        [100, 50],
        [300, 130],
      ],
      [
        [300, 130],
        [100, 50],
      ],
      [
        [300, 50],
        [100, 130],
      ],
    ] as [number, number][][]) {
      expect(tegn('rektangel', [fra as [number, number], til as [number, number]])).toMatchObject({
        rekt,
      });
    }
    // Den lengste siden er 200, og draget går opp og til venstre.
    expect(
      tegn(
        'ellipse',
        [
          [300, 300],
          [100, 220],
        ],
        true,
      ),
    ).toMatchObject({
      rekt: { x: 100, y: 100, bredde: 200, hoyde: 200 },
    });
  });

  it('låser linjer til 45°', () => {
    expect(
      tegn(
        'pil',
        [
          [0, 0],
          [100, 12],
        ],
        true,
      ),
    ).toMatchObject({ til: { x: 100, y: 0 } });
    // (100, 80) på diagonalen (1, 1) er (90, 90).
    expect(
      tegn(
        'linje',
        [
          [0, 0],
          [100, 80],
        ],
        true,
      ),
    ).toMatchObject({ til: { x: 90, y: 90 } });
    expect(
      tegn(
        'linje',
        [
          [50, 50],
          [48, -30],
        ],
        true,
      ),
    ).toMatchObject({ til: { x: 50, y: -30 } });
  });

  it('lager ingenting av et drag uten utstrekning', () => {
    expect(
      tegn('rektangel', [
        [5, 5],
        [5, 90],
      ]),
    ).toBeNull();
    expect(
      tegn('pil', [
        [5, 5],
        [5, 5],
      ]),
    ).toBeNull();
  });

  it('gir mål i kildepiksler ut fra hvor stort bildet vises', () => {
    // 2,25 punkt med to kildepiksler per punkt.
    expect(
      tegn('pil', [
        [0, 0],
        [100, 0],
      ]),
    ).toMatchObject({ tykkelse: 4.5, spisser: 'slutt' });
    expect(
      tegn('linje', [
        [0, 0],
        [100, 0],
      ]),
    ).toMatchObject({ spisser: 'ingen' });
    expect(
      tegn('markeringspenn', [
        [0, 0],
        [100, 0],
      ]),
    ).toMatchObject({
      tykkelse: 24,
      dekkevne: 0.45,
      farge: '#FFD43B',
    });
  });

  it('har entydige navn og id-er', () => {
    expect(new Set(VERKTOY.map((v) => v.id)).size).toBe(VERKTOY.length);
    expect(new Set(VERKTOY.map((v) => v.navn)).size).toBe(VERKTOY.length);
  });
});

describe('frihånd', () => {
  it('beholder start og slutt og jevner ut det mellom', () => {
    const jevnet = jevnUt(
      [
        { x: 0, y: 0 },
        { x: 10, y: 8 },
        { x: 20, y: 0 },
      ],
      3,
    );
    // Midtpunktet blir (0 + 2 · 8 + 0) / 4 = 4.
    expect(jevnet).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 4 },
      { x: 20, y: 0 },
    ]);
  });

  it('tynner tette punkter og holder seg under grensen', () => {
    const tett = Array.from({ length: 101 }, (_, i) => ({ x: i, y: 0 }));
    // Hvert tiende punkt, medregnet start og slutt.
    expect(jevnUt(tett as [Punkt, ...Punkt[]], 10)).toHaveLength(11);
    const lang = Array.from({ length: 90_000 }, (_, i) => ({ x: i, y: 0 }));
    expect(jevnUt(lang as [Punkt, ...Punkt[]], 1).length).toBeLessThanOrEqual(20_000);
  });

  it('skaleres fra hjørnet', () => {
    const strek = {
      type: 'frihand',
      id: 'f',
      penn: 'penn',
      farge: '#000000',
      tykkelse: 2,
      dekkevne: 1,
      plassertI: { x: 0, y: 0, bredde: 10, hoyde: 10 },
      punkter: [
        { x: 10, y: 10 },
        { x: 20, y: 30 },
        { x: 30, y: 10 },
      ],
    } satisfies Objekt;
    expect(reglerFor(strek).dra(strek, 'so', { x: 50, y: 20 }, false, omgivelser)).toMatchObject({
      punkter: [
        { x: 10, y: 10 },
        { x: 30, y: 20 },
        { x: 50, y: 10 },
      ],
    });
  });
});

describe('størrelse og treff', () => {
  const rekt = tegn('rektangel', [
    [100, 100],
    [300, 200],
  ]) as Objekt;
  const dra = (id: string, x: number, y: number, laast = false) =>
    reglerFor(rekt).dra(rekt, id, { x, y }, laast, omgivelser);

  it('holder motsatt side fast, også når håndtaket dras forbi', () => {
    expect(dra('nv', 50, 80)).toMatchObject({ rekt: { x: 50, y: 80, bredde: 250, hoyde: 120 } });
    expect(dra('n', 0, 250)).toMatchObject({ rekt: { x: 100, y: 200, bredde: 200, hoyde: 50 } });
    // 200 × 100 skalert med 1,5, som er den største av 300/200 og 110/100.
    expect(dra('so', 400, 210, true)).toMatchObject({
      rekt: { x: 100, y: 100, bredde: 300, hoyde: 150 },
    });
  });

  it('treffer omrisset, men bare fylte former inni', () => {
    const { treffer } = reglerFor(rekt);
    expect(treffer(rekt, { x: 100, y: 150 }, 4)).toBe(true);
    expect(treffer(rekt, { x: 200, y: 150 }, 4)).toBe(false);
    expect(treffer({ ...rekt, fyll: '#FFFFFF' } as Objekt, { x: 200, y: 150 }, 4)).toBe(true);
    const oval = tegn('ellipse', [
      [100, 100],
      [300, 200],
    ]) as Objekt;
    // Hjørnet av rammen er langt fra selve ellipsen.
    expect(reglerFor(oval).treffer(oval, { x: 102, y: 102 }, 4)).toBe(false);
    expect(reglerFor(oval).treffer(oval, { x: 200, y: 100 }, 4)).toBe(true);
  });
});

describe('tekstboks med peker', () => {
  it('legger boksen der draget slutter, med siden mot målet', () => {
    const b = boks();
    expect(b.pekere.map((p) => p.maal)).toEqual([{ x: 100, y: 100 }]);
    expect(b.rekt.x).toBe(400);
    expect(b.rekt.y + b.rekt.hoyde / 2).toBeCloseTo(100);
    const over = tegn('tekstboks-peker', [
      [500, 500],
      [500, 300],
    ]) as Tekstboks;
    expect(over.rekt.y + over.rekt.hoyde).toBeCloseTo(300);
    expect(over.rekt.x + over.rekt.bredde / 2).toBeCloseTo(500);
  });

  it('lar bredden følge teksten, mens målet og siden mot det står fast', () => {
    const venstre = tegn('tekstboks-peker', [
      [900, 100],
      [600, 100],
    ]) as Tekstboks;
    const kort = medTekst(venstre, 'Ja', true, omgivelser);
    const lang = medTekst(kort, 'En lengre forklaring '.repeat(6), true, omgivelser);
    for (const b of [venstre, kort, lang]) {
      expect(b.rekt.x + b.rekt.bredde).toBeCloseTo(600);
      expect(b.pekere[0]?.maal).toEqual({ x: 900, y: 100 });
    }
    // Største bredde er 170 punkt, og da brytes teksten i stedet.
    expect(lang.rekt.bredde).toBe(340);
    expect(lang.rekt.hoyde).toBeGreaterThan(2 * kort.rekt.hoyde);
  });

  it('flytter boksen uten å flytte spissene, og omvendt', () => {
    const b = boks();
    const { flytt, dra } = reglerFor(b);
    expect(flytt(b, 50, -20)).toMatchObject({ rekt: { x: 450 }, pekere: b.pekere });
    const flyttet = dra(b, b.pekere[0]?.id ?? '', { x: 7, y: 8 }, false, omgivelser);
    expect(flyttet).toMatchObject({ rekt: b.rekt, pekere: [{ maal: { x: 7, y: 8 } }] });
  });

  it('får en ny peker med egen id for hvert drag', () => {
    const b = boks();
    const to = reglerFor(b).dra(b, NY_PEKER, { x: 1, y: 2 }, false, omgivelser);
    const uten = { ...to, pekere: to.pekere.slice(1) };
    const tre = reglerFor(uten).dra(uten, NY_PEKER, { x: 3, y: 4 }, false, omgivelser);
    expect(new Set([...b.pekere, ...tre.pekere].map((p) => p.id)).size).toBe(3);
  });

  it('beholder høyden som teksten trenger når bredde og skrift endres', () => {
    const b = medTekst(boks(), 'Flytt knappen til venstre side', false, omgivelser);
    const { dra, medUtseende } = reglerFor(b);
    const smal = dra(b, 'o', { x: b.rekt.x, y: 0 }, false, omgivelser);
    // Aldri smalere enn 36 punkt.
    expect(smal.rekt.bredde).toBe(72);
    expect(smal.rekt.hoyde).toBeGreaterThan(b.rekt.hoyde);
    expect(medUtseende(b, { skriftstorrelse: 20 }, omgivelser).rekt.hoyde).toBeGreaterThan(
      b.rekt.hoyde,
    );
  });

  it('velger lesbar tekst på alle bakgrunner', () => {
    expect(lesbarTekstfarge(null)).toBe('#12332D');
    expect(lesbarTekstfarge('#FFFFFF')).toBe('#12332D');
    expect(lesbarTekstfarge('#FFD43B')).toBe('#12332D');
    expect(lesbarTekstfarge('#12332D')).toBe('#FFFFFF');
    expect(lesbarTekstfarge('#1F66E5')).toBe('#FFFFFF');
  });
});

describe('siktet, som lupen viser', () => {
  const former = [
    'rektangel',
    'ellipse',
    'pil',
    'linje',
    'frihand',
    'tekstboks',
    'tekstboks-peker',
    'utsnitt',
    'sladd',
  ];

  it('er punktet håndtaket faktisk havner på, også med lås og forbi motsatt side', () => {
    for (const verktoy of former) {
      const objekt = tegn(verktoy, [
        [300, 300],
        [400, 340],
        [500, 360],
      ]) as Objekt;
      const regler = reglerFor(objekt);
      for (const { id } of regler.haandtak(objekt, omgivelser)) {
        for (const til of [
          { x: 640, y: 390 },
          { x: 120, y: 200 },
        ]) {
          for (const laast of [false, true]) {
            const sikt = regler.sikt?.(objekt, id, til, laast, omgivelser) ?? til;
            const slapp = regler.dra(objekt, id, til, laast, omgivelser);
            // Å dra uten lås rett til siktet gir det samme.
            const direkte = regler.dra(objekt, id, sikt, false, omgivelser);
            const naer = JSON.parse(JSON.stringify(slapp), (_, v) =>
              typeof v === 'number' ? expect.closeTo(v, 6) : v,
            );
            expect(direkte, `${verktoy} ${id} ${laast}`).toEqual(naer);
          }
        }
      }
    }
  });

  it('er hjørnet eller enden når noe tegnes, og målet når en boks med peker trekkes ut', () => {
    const [fra, til] = [
      { x: 100, y: 100 },
      { x: 300, y: 150 },
    ];
    const bilde = {
      beskjaering: { x: 0, y: 0, bredde: 250, hoyde: 400 },
      kildestorrelse: { bredde: 280, hoyde: 400 },
    };
    const sikt = (id: string, laast: boolean) => finnVerktoy(id)?.sikt?.(fra, til, laast, bilde);
    expect(sikt('rektangel', false)).toEqual(til);
    expect(sikt('rektangel', true)).toEqual({ x: 300, y: 300 });
    expect(sikt('tekstboks-peker', true)).toEqual(fra);
    expect(sikt('frihand', false)).toBeUndefined();
    // En nummermarkør blir på bildet.
    expect(sikt('nummermarkor', false)).toEqual({ x: 250, y: 150 });
    // Et utsnitt viser det som synes. En sladd dekker også det som er skåret bort.
    expect(sikt('utsnitt', false)).toEqual({ x: 250, y: 150 });
    expect(sikt('sladd', false)).toEqual({ x: 280, y: 150 });
    // Nærmeste retning for (200, 50) er vannrett.
    expect(sikt('pil', true)?.y).toBeCloseTo(100, 9);
  });
});

describe('sladd', () => {
  it('holder seg innenfor originalen', () => {
    expect(
      tegn('sladd', [
        [1500, 800],
        [1900, 1200],
      ]),
    ).toEqual({ id: 'ny', type: 'sladd', rekt: { x: 1500, y: 800, bredde: 100, hoyde: 100 } });
    expect(
      tegn('sladd', [
        [1700, 100],
        [1900, 300],
      ]),
    ).toBeNull();
  });
});

describe('forstørret utsnitt', () => {
  const lag = (...punkter: [number, number][]) => {
    const o = tegn('utsnitt', punkter);
    if (o?.type !== 'utsnitt') throw new Error('Mangler utsnitt');
    return o;
  };
  const { dra, flytt } = reglerFor(lag([100, 100], [300, 200]));

  it('legges ved siden av detaljen, tre ganger så stort og innenfor bildet', () => {
    const { kilde, maal } = lag([100, 100], [300, 200]);
    expect(kilde).toEqual({ x: 100, y: 100, bredde: 200, hoyde: 100 });
    // 14 punkt luft er 28 kildepiksler.
    expect(maal).toMatchObject({ x: 328, bredde: 600, hoyde: 300 });
    expect(maal.y).toBeGreaterThanOrEqual(0);
  });

  it('legges utenfor bildet når det ikke er plass uten å dekke detaljen', () => {
    const { maal } = lag([100, 100], [1500, 800]);
    expect(maal.y).toBeGreaterThanOrEqual(900);
  });

  it('beholder sideforholdet og detaljen når det skaleres, og flytter bare seg selv', () => {
    const o = lag([100, 100], [300, 200]);
    const { x, y } = o.maal;
    // Dobbelt så bredt som nå: 1200 × 600.
    const stort = dra(o, 'so', { x: x + 1200, y: y + 600 }, false, omgivelser);
    expect(stort).toEqual({ ...o, maal: { x, y, bredde: 1200, hoyde: 600 } });
    expect(flytt(o, 5, -5)).toEqual({ ...o, maal: { ...o.maal, x: x + 5, y: y - 5 } });
  });

  it('beholder forstørrelsen når detaljen endres', () => {
    const o = lag([100, 100], [300, 200]);
    const { x, y } = o.maal;
    expect(dra(o, 'kilde-so', { x: 200, y: 300 }, false, omgivelser)).toEqual({
      ...o,
      kilde: { x: 100, y: 100, bredde: 100, hoyde: 200 },
      maal: { x, y, bredde: 300, hoyde: 600 },
    });
    // Detaljen kan ikke dras ut av bildet.
    expect(dra(o, 'kilde', { x: 0, y: 900 }, false, omgivelser)).toEqual({
      ...o,
      kilde: { x: 0, y: 800, bredde: 200, hoyde: 100 },
    });
  });
});
