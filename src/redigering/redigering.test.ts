import { redo, undo } from 'prosemirror-history';
import { TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { lesDokument } from '../dokument/les';
import type { Dokument, Kommentar } from '../dokument/skjema';
import { testmaaler } from '../test/fonter';
import { TESTBILDE, testdokument } from '../test/testdokument';
import { flyttNed, flyttOpp } from './flytting';
import { fortsettUnder } from './innsetting';
import { type Innhold, tilInnhold, tilNode } from './omforming';
import { Redaktor } from './redaktor';

const innhold = ({ tittel, retning, blokker }: Dokument): Innhold => ({ tittel, retning, blokker });
const tekst = (tekst: string): Dokument['blokker'][number] => ({
  type: 'tekst',
  stil: 'brodtekst',
  liste: null,
  innhold: tekst ? [{ tekst }] : [],
});

/** Klargjøringen av bilder blir ferdig først når testen sier det. */
function lag(start: Innhold) {
  const ventende: { ferdig: () => void; feil: () => void }[] = [];
  const feil: unknown[] = [];
  const redaktor = new Redaktor(
    {
      maaler: testmaaler,
      bildeadresse: (id) => id,
      hentOriginal: async () => new Blob(),
      leggTilBilde: () =>
        new Promise((ok, avvis) => {
          ventende.push({
            ferdig: () => ok({ id: TESTBILDE.id, storrelse: TESTBILDE.storrelse }),
            feil: () => avvis(new Error('skadet')),
          });
        }),
      vedBildefeil: (f) => feil.push(...f.avviste),
    },
    start,
  );
  const skriv = (tekst: string) =>
    redaktor.utfor((s, d) => {
      d?.(s.tr.insertText(tekst));
      return true;
    });
  const marker = (pos: number) =>
    redaktor.utfor((s, d) => {
      d?.(s.tr.setSelection(TextSelection.create(s.doc, pos)));
      return true;
    });
  const oversikt = () =>
    redaktor.avledet.innhold.blokker.map((b) =>
      b.type === 'tekst' ? b.innhold.map((t) => t.tekst).join('') : b.type,
    );
  const vent = async (i: number, slik: 'ferdig' | 'feil' = 'ferdig') => {
    while (!ventende[i]) await Promise.resolve();
    ventende[i][slik]();
    for (let n = 0; n < 5; n++) await Promise.resolve();
  };
  return { redaktor, skriv, marker, oversikt, vent, feil };
}

const tomt: Innhold = { tittel: '', retning: 'staende', blokker: [tekst('')] };
const blob = new Blob();

describe('omforming', () => {
  it('bevarer alt innhold begge veier', () => {
    expect(tilInnhold(tilNode(innhold(testdokument)))).toEqual(innhold(testdokument));
  });

  it('gir samme blokkobjekt for uendrede avsnitt', () => {
    const { redaktor, skriv } = lag(innhold(testdokument));
    const for_ = redaktor.avledet.innhold.blokker;
    skriv('x');
    const etter = redaktor.avledet.innhold.blokker;
    expect(etter[1]).toBe(for_[1]);
  });
});

describe('innsetting av bilder', () => {
  it('deler avsnittet ved markøren og velger bildet', async () => {
    const { redaktor, marker, oversikt, vent } = lag({ ...tomt, blokker: [tekst('forøretter')] });
    marker(4);
    const ferdig = redaktor.settInnBilder([blob]);
    await vent(0);
    await ferdig;
    expect(oversikt()).toEqual(['for', 'illustrasjon', 'øretter']);
    expect(redaktor.utfor(undo)).toBe(true);
    expect(oversikt()).toEqual(['forøretter']);
  });

  it('beholder plassen og markøren når brukeren skriver videre imens', async () => {
    const { redaktor, skriv, oversikt, vent } = lag({ ...tomt, blokker: [tekst('Se her:')] });
    const ferdig = redaktor.settInnBilder([blob]);
    skriv(' knappen');
    await vent(0);
    await ferdig;
    skriv(' må flyttes');
    expect(oversikt()).toEqual(['Se her:', 'illustrasjon', ' knappen må flyttes']);
  });

  it('setter flere filer i rekkefølge, forklarer feil og fortsetter', async () => {
    const { redaktor, oversikt, vent, feil } = lag(tomt);
    const ferdig = redaktor.settInnBilder([blob, blob, blob]);
    await vent(0);
    await vent(1, 'feil');
    await vent(2);
    await ferdig;
    expect(oversikt()).toEqual(['illustrasjon', 'illustrasjon', '']);
    expect(feil).toHaveLength(1);
  });

  it('setter inn bildet selv om brukeren sletter innholdet rundt plassen', async () => {
    const { redaktor, oversikt, vent } = lag({ ...tomt, blokker: [tekst('Se her')] });
    const ferdig = redaktor.settInnBilder([blob]);
    redaktor.utfor((s, d) => {
      d?.(s.tr.delete(4, 7));
      return true;
    });
    await vent(0);
    await ferdig;
    expect(oversikt()).toEqual(['Se ', 'illustrasjon', '']);
  });

  it('setter inn alle bildene selv om det første endres imens', async () => {
    const { redaktor, oversikt, vent } = lag(tomt);
    const ferdig = redaktor.settInnBilder([blob, blob, blob]);
    await vent(0);
    const forste = redaktor.avledet.innhold.blokker[0];
    if (forste?.type !== 'illustrasjon') throw new Error('Mangler bildet');
    redaktor.endreIllustrasjon(forste.id, (ill) => ({ ...ill, objekter: [] }));
    await vent(1);
    await vent(2);
    await ferdig;
    expect(oversikt()).toEqual(['illustrasjon', 'illustrasjon', 'illustrasjon', '']);
    expect(redaktor.avledet.innhold.blokker[0]).toMatchObject({ id: forste.id });
  });

  it('beholder rekkefølgen når neste bilde limes inn før det første er klart', async () => {
    const { redaktor, vent, oversikt, skriv } = lag({ ...tomt, blokker: [tekst('Se her')] });
    const bilder = () =>
      redaktor.avledet.innhold.blokker.flatMap((b) => (b.type === 'illustrasjon' ? [b.id] : []));
    const ferdig = [redaktor.settInnBilder([blob]), redaktor.settInnBilder([blob])];
    await vent(0);
    const [forste] = bilder();
    await vent(1);
    await Promise.all(ferdig);
    expect(bilder()[0]).toBe(forste);
    redaktor.utfor(fortsettUnder);
    skriv('Etterpå');
    expect(oversikt()).toEqual(['Se her', 'illustrasjon', 'illustrasjon', 'Etterpå']);
  });

  it('setter ikke bildet i et annet dokument', async () => {
    const { redaktor, oversikt, vent } = lag(tomt);
    const ferdig = redaktor.settInnBilder([blob]);
    redaktor.vis({ ...tomt, blokker: [tekst('Annet dokument')] });
    await vent(0);
    await ferdig;
    expect(oversikt()).toEqual(['Annet dokument']);
  });
});

describe('bilder i lister', () => {
  const punkt = (t: string): Dokument['blokker'][number] => ({
    ...(tekst(t) as Extract<Dokument['blokker'][number], { type: 'tekst' }>),
    liste: { type: 'nummer', niva: 1 },
  });

  it('fortsetter listen under bildet', async () => {
    const { redaktor, skriv, vent, oversikt } = lag({ ...tomt, blokker: [punkt('Steg')] });
    const ferdig = redaktor.settInnBilder([blob, blob]);
    await vent(0);
    await vent(1);
    await ferdig;
    redaktor.utfor(fortsettUnder);
    skriv('Neste');
    expect(oversikt()).toEqual(['Steg', 'illustrasjon', 'illustrasjon', 'Neste']);
    expect(redaktor.avledet.innhold.blokker[3]).toMatchObject({
      liste: { type: 'nummer', niva: 1 },
    });
  });
});

describe('flytting', () => {
  const rekkefolge = (r: Redaktor) =>
    r.avledet.innhold.blokker.map((b) =>
      b.type === 'illustrasjon' ? b.id : b.type === 'tekst' ? 't' : b.type,
    );

  it('flytter hele illustrasjonen uendret og angrer i ett trinn', () => {
    const { redaktor } = lag(innhold(testdokument));
    const start = redaktor.avledet.innhold;
    const slutt = redaktor.tilstand.doc.content.size;
    redaktor.flyttIllustrasjon('ill-1', slutt);
    expect(rekkefolge(redaktor).slice(-2)).toEqual(['ill-2', 'ill-1']);
    expect(redaktor.avledet.innhold.blokker.at(-1)).toBe(start.blokker[2]);
    // Kommentarnumrene følger den nye rekkefølgen.
    expect([...redaktor.avledet.nummerering.kommentarer.keys()]).toEqual(['k3', 'k1', 'k2']);
    redaktor.utfor(undo);
    expect(redaktor.avledet.innhold).toEqual(start);
  });

  it('stopper ved begynnelsen og slutten av dokumentet', () => {
    const { redaktor } = lag({ ...tomt, blokker: testdokument.blokker.slice(2, 4) });
    redaktor.velgIllustrasjon('ill-1');
    expect(redaktor.kan(flyttOpp)).toBe(false);
    expect(redaktor.utfor(flyttNed)).toBe(true);
    expect(rekkefolge(redaktor)).toEqual(['t', 'ill-1']);
    expect(redaktor.kan(flyttNed)).toBe(false);
    expect(redaktor.kan(flyttOpp)).toBe(true);
  });

  it('gir en kopi nye id-er på alt, mens originalen beholder sine', () => {
    const { redaktor } = lag(innhold(testdokument));
    const original = redaktor.avledet.innhold.blokker[2];
    redaktor.utfor((s, d) => {
      const node = s.doc.child(2);
      d?.(s.tr.insert(0, node));
      return true;
    });
    const { blokker } = redaktor.avledet.innhold;
    expect(blokker[3]).toBe(original);
    const ider = (b: unknown) =>
      [...JSON.stringify(b).matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
    expect(ider(blokker[0])).toHaveLength(ider(original).length);
    expect(ider(blokker[0]).filter((id) => ider(original).includes(id))).toEqual([]);
    expect(blokker[0]).toMatchObject({ bildeId: TESTBILDE.id });
    expect(() => lesDokument({ ...testdokument, blokker })).not.toThrow();
    redaktor.utfor(undo);
    expect(redaktor.avledet.innhold.blokker).toEqual(testdokument.blokker);
  });
});

describe('felles angrehistorikk', () => {
  const kommentarer = (r: Redaktor): Kommentar[] =>
    r.avledet.innhold.blokker.flatMap((b) => (b.type === 'illustrasjon' ? b.kommentarer : []));
  const skrivKommentar = (r: Redaktor, tekst: string) =>
    r.endreIllustrasjon(
      'ill-1',
      (ill) => ({
        ...ill,
        kommentarer: ill.kommentarer.map((k) => (k.id === 'k1' ? { ...k, tekst } : k)),
      }),
      { samle: 'kommentar:k1' },
    );

  it('angrer tekst, tegning og kommentar i motsatt rekkefølge', () => {
    const { redaktor, skriv } = lag(innhold(testdokument));
    const start = redaktor.avledet.innhold;
    skriv('A');
    const medTekst = redaktor.avledet.innhold;
    redaktor.endreIllustrasjon('ill-1', (ill) => ({ ...ill, objekter: ill.objekter.slice(1) }));
    const utenPil = redaktor.avledet.innhold;
    for (const t of ['Fl', 'Fly', 'Flyt']) skrivKommentar(redaktor, t);
    expect(kommentarer(redaktor)[0]?.tekst).toBe('Flyt');

    // Tre tastetrykk i samme felt er ett trinn.
    redaktor.utfor(undo);
    expect(redaktor.avledet.innhold).toEqual(utenPil);
    redaktor.utfor(undo);
    expect(redaktor.avledet.innhold).toEqual(medTekst);
    redaktor.utfor(undo);
    expect(redaktor.avledet.innhold).toEqual(start);
    redaktor.utfor(redo);
    redaktor.utfor(redo);
    expect(redaktor.avledet.innhold).toEqual(utenPil);
  });

  // k4 ligger utenfor beskjæringen og skal ikke ha nummer.
  it('nummererer på nytt når en kommentar slettes og angres', () => {
    const { redaktor } = lag(innhold(testdokument));
    const numre = () =>
      [...redaktor.avledet.nummerering.kommentarer].map(([id, n]) => `${id}:${n}`);
    expect(numre()).toEqual(['k1:1', 'k2:2', 'k3:3']);
    redaktor.endreIllustrasjon('ill-1', (ill) => ({
      ...ill,
      kommentarer: ill.kommentarer.filter((k) => k.id !== 'k2'),
    }));
    expect(numre()).toEqual(['k1:1', 'k3:2']);
    redaktor.utfor(undo);
    expect(numre()).toEqual(['k1:1', 'k2:2', 'k3:3']);
  });
});
