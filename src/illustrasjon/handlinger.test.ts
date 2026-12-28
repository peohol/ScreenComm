import { redo, undo } from 'prosemirror-history';
import { NodeSelection, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import type { Illustrasjon, Objekt } from '../dokument/skjema';
import { slettValgt } from '../redigering/flytting';
import { Redaktor } from '../redigering/redaktor';
import { testmaaler } from '../test/fonter';
import { TESTBILDE, testdokument } from '../test/testdokument';
import {
  beskjaerer,
  nullstillBeskjaering,
  vekslBeskjaering,
  velgKant,
} from './beskjaering/handlinger';
import {
  apneStor,
  avbryt,
  avsluttSkriving,
  brukVerktoy,
  dupliser,
  fjernPeker,
  flytt,
  flyttBakover,
  flyttForover,
  leggTilPeker,
  redigerTekst,
  settInn,
  settUtseende,
  skrivTekst,
  slett,
  velgObjekt,
  velgVerktoy,
} from './handlinger';
import { finnVerktoy, GRUNNUTSEENDE } from './objekter/register';
import { utseendeFor } from './standardvalg';
import { settStorrelse, valgtStorrelse } from './storrelsevalg';
import {
  aktivIllustrasjon,
  erStor,
  PANORER,
  tegnetilstand,
  tegningAv,
  VELG,
  valgtObjekt,
} from './tilstand';

function lag() {
  const redaktor = new Redaktor(
    {
      maaler: testmaaler,
      hentOriginal: async () => new Blob(),
      bildeadresse: (id) => id,
      leggTilBilde: async () => TESTBILDE,
      utvidelser: [tegnetilstand(testmaaler)],
    },
    testdokument,
  );
  const ill = (): Illustrasjon => {
    const funnet = redaktor.avledet.innhold.blokker.find(
      (b) => b.type === 'illustrasjon' && b.id === 'ill-1',
    );
    if (funnet?.type !== 'illustrasjon') throw new Error('Mangler bildet');
    return funnet;
  };
  const ider = () => ill().objekter.map((o) => o.id);
  const objekt = <T extends Objekt['type']>(id: string, type: T) => {
    const o = ill().objekter.find((o) => o.id === id);
    if (o?.type !== type) throw new Error(`Mangler ${id}`);
    return o as Extract<Objekt, { type: T }>;
  };
  const gjor = (...kommandoer: Parameters<Redaktor['utfor']>[0][]) =>
    kommandoer.map((k) => redaktor.utfor(k));
  // Markøren i overskriften. Ellers er det siste bildet valgt fra start.
  gjor((s, d) => {
    d?.(s.tr.setSelection(TextSelection.create(s.doc, 1)));
    return true;
  });
  return { redaktor, ill, ider, objekt, gjor, tegning: () => tegningAv(redaktor.tilstand) };
}

const nyBoks = (r: Redaktor): Objekt => {
  const ill = aktivIllustrasjon(r.tilstand);
  const verktoy = finnVerktoy('tekstboks-peker');
  if (!ill || !verktoy) throw new Error('Mangler bilde');
  const objekt = verktoy.lag([{ x: 500, y: 500 }], {
    id: 'ny',
    illustrasjon: ill,
    punkt: 2,
    original: ill.kildestorrelse,
    maaler: testmaaler,
    utseende: { ...GRUNNUTSEENDE, ...verktoy.standard },
    laast: false,
  });
  if (objekt?.type !== 'tekstboks') throw new Error('Mangler boks');
  return objekt;
};

describe('handlinger på markeringer', () => {
  it('gjør ingenting uten et valgt objekt', () => {
    const { redaktor, gjor } = lag();
    const for_ = redaktor.avledet.innhold;
    expect(gjor(slett, dupliser, flytt(1, 0), leggTilPeker, avbryt)).toEqual(Array(5).fill(false));
    gjor(velgObjekt('ill-1', null));
    expect(gjor(slett, dupliser, flytt(1, 0))).toEqual([false, false, false]);
    expect(redaktor.avledet.innhold).toBe(for_);
  });

  it('flytter i kildepiksler, og samler tastetrykk i ett angretrinn', () => {
    const { gjor, objekt } = lag();
    gjor(velgObjekt('ill-1', 'boks'), flytt(1, 0), flytt(1, 0), flytt(0, 10));
    expect(objekt('boks', 'tekstboks').rekt).toMatchObject({ x: 1652, y: 310 });
    expect(objekt('boks', 'tekstboks').pekere[0]?.maal).toEqual({ x: 1200, y: 200 });
    gjor(undo);
    expect(objekt('boks', 'tekstboks').rekt).toMatchObject({ x: 1650, y: 300 });
  });

  it('flytter bare spissen når den har fokus, og sletter bare den', () => {
    const { gjor, objekt, ider } = lag();
    gjor(velgObjekt('ill-1', 'boks', 'peker'), flytt(-10, 1));
    expect(objekt('boks', 'tekstboks')).toMatchObject({
      rekt: { x: 1650, y: 300 },
      pekere: [{ maal: { x: 1190, y: 201 } }],
    });
    gjor(slett);
    expect(objekt('boks', 'tekstboks').pekere).toEqual([]);
    gjor(slett);
    expect(ider()).toEqual(['pil', 'sladd']);
  });

  it('legger til og fjerner pekere enkeltvis', () => {
    const { gjor, objekt } = lag();
    gjor(velgObjekt('ill-1', 'boks'), leggTilPeker);
    expect(objekt('boks', 'tekstboks').pekere).toHaveLength(2);
    // Den nye har fokus og er den som fjernes.
    gjor(fjernPeker);
    expect(objekt('boks', 'tekstboks').pekere.map((p) => p.id)).toEqual(['peker']);
  });

  it('dupliserer med nye id-er og velger kopien', () => {
    const { gjor, ill, ider, tegning, redaktor } = lag();
    gjor(velgObjekt('ill-1', 'boks'), dupliser);
    const kopi = ill().objekter[2];
    expect(kopi).toMatchObject({
      type: 'tekstboks',
      tekst: 'Gjør denne større, og bruk ærlig tekst',
    });
    expect(tegning().valgt).toBe(kopi?.id);
    const alle = ill().objekter.flatMap((o) => [
      o.id,
      ...(o.type === 'tekstboks' ? o.pekere.map((p) => p.id) : []),
    ]);
    expect(new Set(alle).size).toBe(alle.length);
    redaktor.utfor(undo);
    expect(ider()).toEqual(['pil', 'boks', 'sladd']);
    expect(tegning().valgt).toBeNull();
  });

  it('endrer rekkefølgen forbi sladder, som alltid ligger underst', () => {
    const { gjor, ider } = lag();
    gjor(velgObjekt('ill-1', 'pil'));
    expect(gjor(flyttBakover)).toEqual([false]);
    gjor(flyttForover);
    expect(ider()).toEqual(['boks', 'pil', 'sladd']);
    expect(gjor(flyttForover)).toEqual([false]);
  });

  it('endrer utseendet og husker det for verktøyet', () => {
    const { gjor, objekt, tegning } = lag();
    gjor(
      velgObjekt('ill-1', 'pil'),
      settUtseende({ farge: '#1F66E5' }),
      settUtseende({ spisser: 'begge' }),
    );
    expect(objekt('pil', 'linje')).toMatchObject({
      farge: '#1F66E5',
      spisser: 'begge',
      tykkelse: 8,
    });
    expect(utseendeFor(tegning().valg, 'pil')).toMatchObject({
      farge: '#1F66E5',
      spisser: 'begge',
    });
    expect(utseendeFor(tegning().valg, 'rektangel').farge).toBe('#D8127D');
    gjor(undo);
    expect(objekt('pil', 'linje').spisser).toBe('slutt');
  });

  it('bytter fra pil til linje når spissen velges bort før det tegnes', () => {
    const { gjor, tegning } = lag();
    gjor(velgObjekt('ill-1', null), velgVerktoy('pil'), settUtseende({ spisser: 'ingen' }));
    expect(tegning().verktoy).toBe('linje');
    expect(utseendeFor(tegning().valg, 'pil').spisser).toBe('slutt');
  });
});

describe('nye tekstbokser', () => {
  it('kommer med i dokumentet når de får tekst, sammen med teksten', () => {
    const { redaktor, gjor, ider, objekt, tegning } = lag();
    const for_ = redaktor.avledet.innhold;
    gjor(velgObjekt('ill-1', null));
    gjor(settInn('ill-1', nyBoks(redaktor), true));
    expect(redaktor.avledet.innhold).toBe(for_);
    expect(valgtObjekt(redaktor.tilstand)?.objekt.id).toBe('ny');
    // Farge og plass kan endres før det er skrevet noe.
    gjor(settUtseende({ farge: '#188245' }), flytt(5, 0));
    expect(redaktor.avledet.innhold).toBe(for_);

    gjor(skrivTekst('F'), skrivTekst('Fl'), skrivTekst('Flytt'), avsluttSkriving);
    expect(ider()).toEqual(['pil', 'boks', 'sladd', 'ny']);
    expect(objekt('ny', 'tekstboks')).toMatchObject({
      tekst: 'Flytt',
      ramme: { farge: '#188245' },
    });
    expect(tegning()).toMatchObject({ valgt: null, skriver: false, nytt: null });
    gjor(undo);
    expect(ider()).toEqual(['pil', 'boks', 'sladd']);
    gjor(redo);
    expect(objekt('ny', 'tekstboks').tekst).toBe('Flytt');
  });

  it('er fortsatt valgt etter Esc, og slettingen av bildet er et eget angretrinn', () => {
    const { redaktor, gjor, ider, tegning } = lag();
    gjor(velgObjekt('ill-1', null));
    gjor(settInn('ill-1', nyBoks(redaktor), true), skrivTekst('Tekst en'), avbryt);
    expect(tegning()).toMatchObject({ valgt: 'ny', skriver: false, nytt: null });

    gjor(slettValgt);
    expect(redaktor.avledet.innhold.blokker.some((b) => 'id' in b && b.id === 'ill-1')).toBe(false);
    gjor(undo);
    expect(ider()).toEqual(['pil', 'boks', 'sladd', 'ny']);
    gjor(redo, undo, undo);
    expect(ider()).toEqual(['pil', 'boks', 'sladd']);
  });

  it('etterlater ingenting når de forlates tomme', () => {
    const { redaktor, gjor } = lag();
    const for_ = redaktor.avledet.innhold;
    gjor(velgObjekt('ill-1', null));
    gjor(settInn('ill-1', nyBoks(redaktor), true), avbryt);
    expect(redaktor.avledet.innhold).toBe(for_);
    gjor(settInn('ill-1', nyBoks(redaktor), true), (s, d) => {
      d?.(s.tr.setSelection(TextSelection.create(s.doc, 1)));
      return true;
    });
    expect(redaktor.avledet.innhold).toBe(for_);
    expect(redaktor.kan(undo)).toBe(false);
  });

  it('fjerner en eldre boks når all teksten slettes', () => {
    const { gjor, ider, objekt } = lag();
    gjor(velgObjekt('ill-1', 'boks'), redigerTekst, skrivTekst(''));
    expect(ider()).toContain('boks');
    gjor(avsluttSkriving);
    expect(ider()).toEqual(['pil', 'sladd']);
    gjor(undo);
    expect(objekt('boks', 'tekstboks').tekst).toBe('Gjør denne større, og bruk ærlig tekst');
  });
});

describe('verktøy og avbryt', () => {
  it('går ett steg tilbake om gangen', () => {
    const { redaktor, gjor, tegning } = lag();
    gjor(velgObjekt('ill-1', null), velgVerktoy('pil'), brukVerktoy('pil'));
    expect(valgtObjekt(redaktor.tilstand)?.objekt.type).toBe('linje');
    gjor(avbryt);
    expect(tegning()).toMatchObject({ valgt: null, verktoy: 'pil' });
    gjor(avbryt);
    expect(tegning().verktoy).toBe(VELG);
    expect(gjor(avbryt)).toEqual([false]);
  });

  it('har sist brukte tegneverktøy klart når et nytt bilde settes inn', async () => {
    const { redaktor, gjor, tegning } = lag();
    gjor(velgObjekt('ill-1', null), velgVerktoy('rektangel'), avbryt);
    expect(tegning().verktoy).toBe(VELG);
    await redaktor.settInnBilder([new Blob()]);
    expect(redaktor.tilstand.selection).toBeInstanceOf(NodeSelection);
    expect(tegning().verktoy).toBe('rektangel');
  });
});

describe('den store flaten', () => {
  it('åpnes for det aktive bildet, og Escape går ett steg tilbake om gangen', () => {
    const { redaktor } = lag();
    expect(redaktor.kan(apneStor)).toBe(false);
    redaktor.utfor(velgObjekt('ill-1', 'pil'));
    redaktor.utfor(velgVerktoy('pil'));
    redaktor.utfor(velgObjekt('ill-1', 'pil'));
    redaktor.utfor(apneStor);
    expect(redaktor.kan(apneStor)).toBe(false);
    for (const [valgt, verktoy, stor] of [
      [null, 'pil', true],
      [null, VELG, true],
      [null, VELG, false],
    ]) {
      redaktor.utfor(avbryt);
      expect(tegningAv(redaktor.tilstand)).toMatchObject({ valgt, verktoy, stor });
    }
    expect(aktivIllustrasjon(redaktor.tilstand)?.id).toBe('ill-1');
    expect(redaktor.kan(avbryt)).toBe(false);
  });

  it('lukkes når markøren går til teksten, og hånden blir ikke med tilbake', () => {
    const { redaktor } = lag();
    redaktor.utfor(velgObjekt('ill-1', null));
    redaktor.utfor(apneStor);
    redaktor.utfor(velgVerktoy(PANORER));
    expect(tegningAv(redaktor.tilstand).verktoy).toBe(PANORER);
    redaktor.settMarkor(1);
    expect(erStor(redaktor.tilstand)).toBe(false);
    redaktor.utfor(velgObjekt('ill-1', null));
    expect(erStor(redaktor.tilstand)).toBe(false);
    expect(tegningAv(redaktor.tilstand).verktoy).toBe(VELG);
    expect(tegningAv(redaktor.tilstand).valg.sisteVerktoy).not.toBe(PANORER);
  });

  it('endrer ikke dokumentet eller historikken', () => {
    const { redaktor, ill } = lag();
    redaktor.utfor(velgObjekt('ill-1', null));
    const for_ = ill();
    redaktor.utfor(apneStor);
    redaktor.utfor(avbryt);
    expect(ill()).toBe(for_);
    expect(redaktor.kan(undo)).toBe(false);
  });
});

describe('sladd på et bilde som vises flere ganger', () => {
  /** Sladden er lagret på `ill-1`, og gjelder også `ill-2`, som viser det samme bildet. */
  const sladder = (r: Redaktor) =>
    r.avledet.innhold.blokker.flatMap((b) =>
      b.type === 'illustrasjon'
        ? b.objekter.flatMap((o) => (o.type === 'sladd' ? [[b.id, o.rekt.x]] : []))
        : [],
    );

  it('kan endres der den synes, og er fortsatt lagret ett sted', () => {
    const { redaktor, gjor } = lag();
    gjor(velgObjekt('ill-2', 'sladd'));
    expect(sladder(redaktor)).toEqual([['ill-1', 100]]);
    gjor(flytt(10, 0));
    expect(sladder(redaktor)).toEqual([['ill-2', 110]]);
    expect(valgtObjekt(redaktor.tilstand)?.objekt.id).toBe('sladd');
    gjor(undo);
    expect(sladder(redaktor)).toEqual([['ill-1', 100]]);
  });

  it('kan fjernes der den synes', () => {
    const { redaktor, gjor } = lag();
    gjor(velgObjekt('ill-2', 'sladd'), slett);
    expect(sladder(redaktor)).toEqual([]);
    gjor(undo);
    expect(sladder(redaktor)).toEqual([['ill-1', 100]]);
  });

  it('blir der den er når noe annet endres', () => {
    const { redaktor, gjor } = lag();
    gjor(velgObjekt('ill-2', null), brukVerktoy('rektangel'));
    expect(sladder(redaktor)).toEqual([['ill-1', 100]]);
  });
});

describe('beskjæring og størrelse', () => {
  it('justeres med piltastene, og kan angres uten å miste markeringer', () => {
    const { redaktor, gjor, ill, ider } = lag();
    gjor(velgObjekt('ill-1', null), vekslBeskjaering, velgKant('v'));
    gjor(flytt(10, 0), flytt(10, 0), velgKant('n'), flytt(0, 5));
    expect(ill().beskjaering).toEqual({ x: 20, y: 5, bredde: 1580, hoyde: 895 });
    // Uten en valgt kant flyttes hele utsnittet, til kanten av bildet.
    gjor(velgKant(null), flytt(-50, 0));
    expect(ill().beskjaering).toEqual({ x: 0, y: 5, bredde: 1580, hoyde: 895 });
    expect(ider()).toEqual(['pil', 'boks', 'sladd']);
    gjor(undo, undo);
    expect(ill().beskjaering).toEqual({ x: 20, y: 0, bredde: 1580, hoyde: 900 });
    gjor(nullstillBeskjaering);
    expect(ill().beskjaering).toEqual({ x: 0, y: 0, bredde: 1600, hoyde: 900 });
    expect(gjor(nullstillBeskjaering)).toEqual([false]);
    expect(beskjaerer(redaktor.tilstand)).toBe(true);
  });

  it('fjerner ikke bildet med Slett, og Esc avslutter', () => {
    const { redaktor, gjor, ider } = lag();
    gjor(velgObjekt('ill-1', null), vekslBeskjaering);
    expect(gjor(slett)).toEqual([true]);
    expect(ider()).toHaveLength(3);
    gjor(avbryt);
    expect(beskjaerer(redaktor.tilstand)).toBe(false);
  });

  it('endrer bredden på arket uten å røre bildet eller markeringene', () => {
    const { redaktor, gjor, ill } = lag();
    const for_ = ill();
    gjor(velgObjekt('ill-1', null), settStorrelse(0.5));
    expect(valgtStorrelse(redaktor.tilstand)).toBeCloseTo(0.5, 9);
    expect({ ...ill(), visningsbredde: null }).toEqual(for_);
    gjor(settStorrelse(5));
    expect(valgtStorrelse(redaktor.tilstand)).toBeCloseTo(1, 9);
    gjor(settStorrelse(null));
    expect(ill()).toEqual(for_);
  });
});
