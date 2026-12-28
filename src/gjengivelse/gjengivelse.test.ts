import { describe, expect, it } from 'vitest';
import { ark, tekststiler } from '../design/dokumentstil';
import type { Blokk, Kommentar, Tekstblokk } from '../dokument/skjema';
import { punktTil } from '../geometri/avbildning';
import { synligInnhold } from '../geometri/innhold';
import { testmaaler } from '../test/fonter';
import { TESTBILDE, testdokument } from '../test/testdokument';
import type { Skrift } from './fonter';
import { brytLinjer } from './linjer';
import { type Ark, ombryt } from './ombryting';
import type { Tegneelement } from './tegneelement';

const skrift: Skrift = {
  familie: 'JetBrains Mono',
  vekt: 400,
  kursiv: false,
  storrelse: 10,
  sperring: 0,
};
// JetBrains Mono: alle tegn er 600 av 1000 enheter brede, altså 6 punkt i størrelse 10.
const TEGN = 6;
const linjer = (tekst: string, antallTegn: number) =>
  brytLinjer([{ tekst, skrift }], antallTegn * TEGN, testmaaler, skrift.storrelse).map((l) =>
    l.biter.map((b) => b.tekst).join(''),
  );

describe('linjebryting', () => {
  it.each([
    ['mellom ord, og mellomrommet henger', 'aa bbb cc', 6, ['aa bbb ', 'cc']],
    [
      'etter bindestrek, men ikke etter skråstrek',
      'aa bbb-ccc dd/ee',
      7,
      ['aa bbb-', 'ccc ', 'dd/ee'],
    ],
    ['for lange ord deles', 'abcdefgh', 3, ['abc', 'def', 'gh']],
    ['linjeskift og tomme linjer beholdes', 'a\n\nb', 5, ['a', '', 'b']],
    ['tom tekst er én linje', '', 5, ['']],
    ['etter tabulator', 'aa\tbbbb', 6, ['aa\t', 'bbbb']],
    // Uten nettleser regnes slike tegn som 10 punkt brede. 24 punkt rommer to.
    ['mellom emoji og østasiatiske tegn', '😀😀漢字', 4, ['😀😀', '漢字']],
    ['men ikke mellom slike tegn og skilletegn', '漢字!', 4, ['漢', '字!']],
    ['sammensatte tegn deles aldri', 'aa👩‍💻', 2, ['aa', '👩‍💻']],
  ])('%s', (_, tekst, bredde, fasit) => {
    expect(linjer(tekst, bredde)).toEqual(fasit);
  });

  it('stopper tabulatoren for hvert fjerde tegn i kode', () => {
    // Stopp ved 24, 48 … punkt. «ab» slutter på 12 og «abcd» på 24.
    const x = (tekst: string) =>
      brytLinjer([{ tekst, skrift }], 1000, testmaaler, skrift.storrelse)[0]?.biter.at(-1)?.x;
    expect(['\tx', 'ab\tx', 'abcd\tx', 'ab\t\tx'].map(x)).toEqual([24, 24, 48, 48]);
  });

  it('dekker hvert tegn nøyaktig én gang, også over stilskifter', () => {
    const stykker = ['Knappen «Meld', ' på» er for li', 'ten på mobil\nog flytter'].map(
      (tekst) => ({
        tekst,
        skrift,
      }),
    );
    const samlet = stykker.map((s) => s.tekst).join('');
    const ut = brytLinjer(stykker, 11 * TEGN, testmaaler, skrift.storrelse);
    expect(ut.map((l) => samlet.slice(l.start, l.slutt)).join('')).toBe(samlet);
    expect(
      ut.every(
        (l) =>
          l.biter.map((b) => b.tekst).join('') === samlet.slice(l.start, l.slutt).replace('\n', ''),
      ),
    ).toBe(true);
  });
});

describe('tegn som mangler i skriften', () => {
  const lop = (tekst: string) => testmaaler.fonter.lop(tekst, skrift);
  it('hentes fra appens andre skrifter, ellers fra maskinen, og blir aldri borte', () => {
    expect(lop('a\tb')).toEqual([{ tekst: 'a b', snitt: 'JetBrainsMono-Regular' }]);
    expect(lop('α ⇧ ✓ 👩‍💻')).toEqual([
      { tekst: 'α ⇧ ', snitt: 'JetBrainsMono-Regular' },
      { tekst: '✓', snitt: null },
      { tekst: ' ', snitt: 'JetBrainsMono-Regular' },
      { tekst: '👩‍💻', snitt: null },
    ]);
    expect(testmaaler.fonter.lop('⌘', { ...skrift, familie: 'Literata' })).toEqual([
      { tekst: '⌘', snitt: 'JetBrainsMono-Regular' },
    ]);
  });
  it('å av to deler blir én å, og usynlige tegn tar ingen plass', () => {
    expect(lop('a\u030a')).toEqual([{ tekst: 'å', snitt: 'JetBrainsMono-Regular' }]);
    expect(testmaaler.bredde('a\u200bb\u00ad', skrift)).toBe(2 * TEGN);
  });
});

const avsnitt = (tekst: string, stil: Tekstblokk['stil'] = 'brodtekst'): Tekstblokk => ({
  type: 'tekst',
  stil,
  liste: null,
  innhold: [{ tekst }],
});
const bilde = (
  id: string,
  bredde: number,
  hoyde: number,
  kommentarer: Kommentar[] = [],
): Blokk => ({
  type: 'illustrasjon',
  id,
  bildeId: 'b',
  kildestorrelse: { bredde, hoyde },
  beskjaering: { x: 0, y: 0, bredde, hoyde },
  visningsbredde: null,
  objekter: [],
  kommentarer,
});
const legg = (...blokker: Blokk[]) => ombryt({ retning: 'staende', blokker }, testmaaler).ark;
const tekstPa = (a: Ark | undefined): string => {
  const les = (e: Tegneelement): string =>
    e.type === 'tekst' ? e.tekst : e.type === 'gruppe' ? e.elementer.map(les).join('') : '';
  return (a?.elementer ?? []).map(les).join('');
};
const MM = 72 / 25.4;
const TEKSTHOYDE = (297 - ark.marg.topp - ark.marg.bunn) * MM;
const LINJE = tekststiler.brodtekst.storrelse * tekststiler.brodtekst.linjehoyde;
const linjeskift = (antall: number) => Array.from({ length: antall }, (_, i) => `L${i}`).join('\n');

describe('ombryting', () => {
  it('fyller arket med hele linjer og fortsetter på neste', () => {
    const perArk = Math.floor(TEKSTHOYDE / LINJE);
    const sider = legg(avsnitt(linjeskift(perArk + 10)));
    expect(sider).toHaveLength(2);
    expect(sider[1]?.start).toMatchObject({ blokk: 0, kommentarId: null });
    expect(tekstPa(sider[1])).toMatch(new RegExp(`^L${perArk}L`));
  });

  it('lar aldri én linje stå alene øverst eller nederst', () => {
    const perArk = Math.floor(TEKSTHOYDE / LINJE);
    const sider = legg(avsnitt(linjeskift(perArk + 1)));
    expect(tekstPa(sider[1])).toBe(`L${perArk - 1}L${perArk}`);
  });

  it('flytter en overskrift sammen med det den hører til', () => {
    const perArk = Math.floor(TEKSTHOYDE / LINJE);
    const sider = legg(
      avsnitt(linjeskift(perArk - 4)),
      avsnitt('Overskrift', 'overskrift2'),
      bilde('i', 1600, 900),
    );
    expect(sider.map((s) => s.start.blokk)).toEqual([0, 1]);
  });

  it('holder illustrasjonen hel og gir ingen blank side', () => {
    const sider = legg(avsnitt('Først'), bilde('i', 400, 4000), avsnitt('Etter'));
    expect(sider.map((s) => s.start.blokk)).toEqual([0, 1, 2]);
    expect(sider.every((s) => s.elementer.length > 0)).toBe(true);
    expect(sider[1]?.brukt).toBeCloseTo(TEKSTHOYDE);
  });

  it('krymper bildet litt for å stå sammen med overskrift og kommentarer', () => {
    // 400 × 900 px blir 675 av 734 punkt høyt. Med overskrift og kommentar ville det blitt for høyt.
    const hoyt = bilde('i', 400, 900, [
      { id: 'k', punkt: { x: 1, y: 1 }, tekst: 'Her', farge: '#000000' },
    ]);
    const sider = legg(avsnitt('Overskrift', 'overskrift1'), hoyt);
    expect(sider).toHaveLength(1);
    expect(sider[0]?.brukt).toBeCloseTo(TEKSTHOYDE - tekststiler.kommentar.luftEtter);
    const smalt = legg(avsnitt('Overskrift', 'overskrift1'), bilde('i', 400, 4000));
    expect(smalt).toHaveLength(1);
    expect(smalt[0]?.brukt).toBeCloseTo(TEKSTHOYDE);
  });

  it('bytter retning på ny side uten blank side imellom', () => {
    const sider = legg(
      avsnitt('a'),
      { type: 'sideskift', retning: 'staende' },
      { type: 'sideskift', retning: 'liggende' },
      avsnitt('b'),
    );
    expect(sider.map((s) => [s.retning, Math.round(s.bredde), Math.round(s.hoyde)])).toEqual([
      ['staende', 595, 842],
      ['liggende', 842, 595],
    ]);
  });

  it('fortsetter en lang kommentarliste med henvisning til bildet', () => {
    const kommentarer = Array.from({ length: 60 }, (_, i) => ({
      id: `k${i}`,
      punkt: { x: 1, y: 1 },
      tekst: `Punkt ${i}`,
      farge: '#000000',
    }));
    const sider = legg(bilde('i', 1600, 900, kommentarer));
    expect(sider).toHaveLength(2);
    expect(sider[1]?.start).toMatchObject({ blokk: 0, tegn: 0 });
    const nr = Number(sider[1]?.start.kommentarId?.slice(1));
    expect(tekstPa(sider[1])).toMatch(new RegExp(`^Bilde 1, fortsetter${nr + 1}Punkt ${nr}`));
  });

  it('flytter bildeteksten med kommentarene når bildet fyller arket', () => {
    const kommentarer = Array.from({ length: 12 }, (_, i) => ({
      id: `k${i}`,
      punkt: { x: 1, y: 1 },
      tekst: 'Denne kommentaren er lang nok til å gå over flere linjer på arket. '.repeat(4),
      farge: '#000000',
    }));
    const sider = legg(bilde('i', 1170, 2532, kommentarer));
    expect(tekstPa(sider[0])).not.toContain('Bilde 1');
    expect(sider[1]?.start).toEqual({ blokk: 0, kommentarId: 'k0', tegn: 0, linje: 0 });
    expect(tekstPa(sider[1])).toMatch(/^Bilde 1(?!, fortsetter)/);
    // A4 er 297 mm høyt, med 18 mm marg oppe og 20 mm nede.
    const flate = (259 * 72) / 25.4;
    for (const side of sider) {
      expect(side.brukt).toBeLessThanOrEqual(flate + 0.01);
    }
  });

  it('legger rutenettpunktet i sak #1 på riktig sted på arket', () => {
    const { ark: sider, plass } = ombryt(synligInnhold(testdokument), testmaaler);
    expect(sider).toHaveLength(2);
    expect([...plass.keys()]).toEqual(['ill-1', 'ill-2']);
    const liggende = sider[1];
    const gruppe = liggende?.elementer.find((e) => e.type === 'gruppe');
    if (gruppe?.type !== 'gruppe') throw new Error('Fant ikke illustrasjonen');
    // Utsnittet er 1200 × 700. (1000, 500) ligger da 2/3 mot høyre og 4/7 ned i det.
    const hjorne = punktTil(gruppe.avbildning, { x: 200, y: 100 });
    const motsatt = punktTil(gruppe.avbildning, { x: 1400, y: 800 });
    const punkt = punktTil(gruppe.avbildning, { x: 1000, y: 500 });
    expect((punkt.x - hjorne.x) / (motsatt.x - hjorne.x)).toBeCloseTo(2 / 3);
    expect((punkt.y - hjorne.y) / (motsatt.y - hjorne.y)).toBeCloseTo(4 / 7);
    expect(tekstPa(liggende)).toContain('Rutenettpunktet');
    expect(tekstPa(liggende)).not.toContain('Skal ikke deles');
    expect(TESTBILDE.storrelse.bredde).toBe(1600);
  });
});
