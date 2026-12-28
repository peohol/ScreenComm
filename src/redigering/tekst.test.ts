import { undo } from 'prosemirror-history';
import { NodeSelection, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { nyIllustrasjon } from '../dokument/lag';
import { listenumre } from '../dokument/nummerering';
import type { Blokk, Tekstblokk, Tekststil } from '../dokument/skjema';
import { testmaaler } from '../test/fonter';
import { TESTBILDE } from '../test/testdokument';
import { Redaktor } from './redaktor';
import { fjernSideskift, liggendeArkForBildet, settInnSideskift, settRetning } from './sider';
import {
  enterIKode,
  enterIListe,
  fjernFormatering,
  flyttNiva,
  gjeldendeFarge,
  harFlagg,
  settFarge,
  settStil,
  slettBakoverVedStart,
  veksleFlagg,
  veksleListe,
} from './tekst';

const p = (tekst: string, stil: Tekststil = 'brodtekst', liste: Tekstblokk['liste'] = null) =>
  ({ type: 'tekst', stil, liste, innhold: tekst ? [{ tekst }] : [] }) satisfies Blokk;
const li = (tekst: string, niva = 0, type: 'punkt' | 'nummer' = 'nummer') =>
  p(tekst, 'brodtekst', { type, niva });
const bilde = () => nyIllustrasjon(TESTBILDE.id, TESTBILDE.storrelse);

function lag(...blokker: Blokk[]) {
  const r = new Redaktor(
    {
      maaler: testmaaler,
      bildeadresse: (id) => id,
      leggTilBilde: async () => TESTBILDE,
      hentOriginal: async () => new Blob(),
    },
    { tittel: '', retning: 'staende', blokker },
  );
  /** Merker fra tegn `a` i blokk `i` til tegn `b` i blokk `j`. */
  const marker = (i: number, a: number, j = i, b = a) =>
    r.utfor((s, d) => {
      const start = (n: number) => {
        let pos = 0;
        for (let k = 0; k < n; k++) pos += s.doc.child(k).nodeSize;
        return pos;
      };
      const node = s.doc.child(i).isAtom;
      d?.(
        s.tr.setSelection(
          node
            ? NodeSelection.create(s.doc, start(i))
            : TextSelection.create(s.doc, start(i) + 1 + a, start(j) + 1 + b),
        ),
      );
      return true;
    });
  /** Kort form: «# » foran overskrift, «kode:» foran kode, og listemerke med innrykk. */
  const vis = () => {
    const { blokker } = r.avledet.innhold;
    const numre = listenumre(blokker);
    return blokker.map((b, i) => {
      if (b.type === 'sideskift') return `--- ${b.retning}`;
      if (b.type === 'illustrasjon') return '[bilde]';
      const tekst = b.innhold.map((t) => t.tekst).join('');
      if (b.liste) return `${'  '.repeat(b.liste.niva)}${numre.get(i) ?? '•'} ${tekst}`;
      return (
        {
          brodtekst: '',
          kode: 'kode:',
          overskrift1: '# ',
          overskrift2: '## ',
          overskrift3: '### ',
        }[b.stil] + tekst
      );
    });
  };
  const biter = (i = 0) => (r.avledet.innhold.blokker[i] as Tekstblokk).innhold;
  return { r, marker, vis, biter };
}

describe('stil', () => {
  it('gjelder alle avsnittene i utvalget, men ikke et det bare så vidt når', () => {
    const { r, marker, vis } = lag(p('en'), p('to'), p('tre'));
    marker(0, 1, 2, 0);
    r.utfor(settStil('overskrift2'));
    expect(vis()).toEqual(['## en', '## to', 'tre']);
  });

  it('avslutter listen når et punkt blir overskrift', () => {
    const { r, marker, vis } = lag(li('en'), li('to'), li('tre'));
    marker(1, 0);
    r.utfor(settStil('overskrift1'));
    expect(vis()).toEqual(['1 en', '# to', '1 tre']);
  });

  it('samler avsnitt på rad i ett kodeavsnitt, som angres i ett trinn', () => {
    const { r, marker, vis } = lag(p('a'), p(''), p('b'), p('c'));
    marker(0, 0, 2, 1);
    r.utfor(settStil('kode'));
    expect(vis()).toEqual(['kode:a\n\nb', 'c']);
    r.utfor(undo);
    expect(vis()).toEqual(['a', '', 'b', 'c']);
  });
});

describe('lister', () => {
  it('teller videre forbi et skjermbilde', () => {
    const { r, marker, vis } = lag(p('en'), bilde(), p('to'));
    marker(0, 0, 2, 2);
    r.utfor(veksleListe('nummer'));
    expect(vis()).toEqual(['1 en', '[bilde]', '2 to']);
    r.utfor(veksleListe('nummer'));
    expect(vis()).toEqual(['en', '[bilde]', 'to']);
  });

  it('lar et punkt ligge høyst ett nivå under punktet foran', () => {
    const { r, marker, vis } = lag(li('en'), bilde(), li('to'), li('tre'));
    marker(0, 0);
    expect(r.kan(flyttNiva(1))).toBe(false);
    marker(2, 0, 3, 1);
    r.utfor(flyttNiva(1));
    expect(vis()).toEqual(['1 en', '[bilde]', '  1 to', '  2 tre']);
    marker(3, 0);
    r.utfor(flyttNiva(1));
    expect(vis().at(-1)).toBe('    1 tre');
    expect(r.kan(flyttNiva(1))).toBe(false);
  });

  it('går ut av listen med Enter i et tomt punkt, ett nivå om gangen', () => {
    const { r, marker, vis } = lag(li('en'), li('to', 1));
    marker(1, 2);
    r.utfor(enterIListe);
    expect(vis()).toEqual(['1 en', '  1 to', '  2 ']);
    r.utfor(enterIListe);
    expect(vis().at(-1)).toBe('2 ');
    r.utfor(enterIListe);
    expect(vis().at(-1)).toBe('');
    expect(r.kan(enterIListe)).toBe(false);
  });

  it('deler et punkt i to og bytter ut det som er merket', () => {
    const { r, marker, vis } = lag(li('foretter'), li('siste'));
    marker(0, 3, 0, 4);
    r.utfor(enterIListe);
    expect(vis()).toEqual(['1 for', '2 tter', '3 siste']);
  });

  it('går ett nivå ut, og så til vanlig tekst, med Backspace først i punktet', () => {
    const { r, marker, vis } = lag(li('en'), li('to', 1));
    marker(1, 0);
    r.utfor(slettBakoverVedStart);
    expect(vis()).toEqual(['1 en', '2 to']);
    r.utfor(slettBakoverVedStart);
    expect(vis()).toEqual(['1 en', 'to']);
    expect(r.kan(slettBakoverVedStart)).toBe(false);
  });
});

describe('kode', () => {
  it('får ny linje med Enter, og avsluttes på en tom linje til slutt', () => {
    const { r, marker, vis } = lag(p('a', 'kode'), p('etter'));
    marker(0, 1);
    r.utfor(enterIKode);
    expect(vis()).toEqual(['kode:a\n', 'etter']);
    r.utfor(enterIKode);
    expect(vis()).toEqual(['kode:a', '', 'etter']);
    r.utfor((s, d) => {
      d?.(s.tr.insertText('x'));
      return true;
    });
    expect(vis()).toEqual(['kode:a', 'x', 'etter']);
  });
});

describe('tegnformatering', () => {
  it('slår på merket når bare en del av utvalget har det, og av når alt har det', () => {
    const { r, marker, biter } = lag(p('abcd'));
    marker(0, 0, 0, 2);
    r.utfor(veksleFlagg('fet'));
    marker(0, 0, 0, 4);
    expect(harFlagg(r.tilstand, 'fet')).toBe(false);
    r.utfor(veksleFlagg('fet'));
    expect(biter()).toEqual([{ tekst: 'abcd', fet: true }]);
    r.utfor(veksleFlagg('fet'));
    expect(biter()).toEqual([{ tekst: 'abcd' }]);
  });

  it('setter farge på utvalget eller på det som skrives videre', () => {
    const { r, marker, biter } = lag(p('abcd'));
    marker(0, 0, 0, 2);
    r.utfor(settFarge('farge', '#1F66E5'));
    expect(gjeldendeFarge(r.tilstand, 'farge')).toBe('#1F66E5');
    marker(0, 0, 0, 4);
    expect(gjeldendeFarge(r.tilstand, 'farge')).toBeUndefined();
    marker(0, 4);
    r.utfor(settFarge('utheving', '#FFE57A'));
    r.utfor((s, d) => {
      d?.(s.tr.insertText('e'));
      return true;
    });
    expect(biter()).toEqual([
      { tekst: 'ab', farge: '#1F66E5' },
      { tekst: 'cd' },
      { tekst: 'e', utheving: '#FFE57A' },
    ]);
  });

  it('fjerner formatering, men beholder listen', () => {
    const { r, marker, vis, biter } = lag(p('Tittel', 'overskrift1'), li('punkt'));
    marker(0, 0, 1, 5);
    r.utfor(veksleFlagg('kursiv'));
    r.utfor(fjernFormatering);
    expect(vis()).toEqual(['Tittel', '1 punkt']);
    expect(biter(1)).toEqual([{ tekst: 'punkt' }]);
  });
});

describe('sideskift og sideretning', () => {
  it('deler avsnittet, og kan fjernes igjen', () => {
    const { r, marker, vis } = lag(p('forretter'));
    marker(0, 3);
    r.utfor(settInnSideskift);
    expect(vis()).toEqual(['for', '--- staende', 'retter']);
    expect(r.avledet.ombryting.ark).toHaveLength(2);
    r.utfor(fjernSideskift);
    expect(vis()).toEqual(['for', 'retter']);
    expect(r.kan(fjernSideskift)).toBe(false);
  });

  it('endrer retningen bare i seksjonen med markøren', () => {
    const { r, marker, vis } = lag(p('a'), { type: 'sideskift', retning: 'staende' }, p('b'));
    marker(2, 0);
    r.utfor(settRetning('liggende'));
    expect(vis()).toEqual(['a', '--- liggende', 'b']);
    marker(0, 0);
    r.utfor(settRetning('liggende'));
    marker(2, 0);
    r.utfor(settRetning('staende'));
    expect(r.avledet.ombryting.ark.map((a) => a.retning)).toEqual(['liggende', 'staende']);
  });

  it('legger et bilde på eget liggende ark uten blanke ark', () => {
    const { r, marker, vis } = lag(p('a'), bilde(), p('b'));
    marker(1, 0);
    r.utfor(liggendeArkForBildet);
    expect(vis()).toEqual(['a', '--- liggende', '[bilde]', '--- staende', 'b']);
    expect(r.kan(liggendeArkForBildet)).toBe(false);
    r.utfor(undo);
    expect(vis()).toEqual(['a', '[bilde]', 'b']);
  });

  it('bruker arket som allerede er der når bildet er først og sist', () => {
    const { r, marker, vis } = lag(bilde(), p(''));
    marker(0, 0);
    r.utfor(liggendeArkForBildet);
    expect(vis()).toEqual(['[bilde]', '']);
    expect(r.avledet.ombryting.ark.map((a) => a.retning)).toEqual(['liggende']);
  });
});
