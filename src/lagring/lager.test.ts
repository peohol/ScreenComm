import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Lager } from './lager';
import { avsnitt, bildeblokk, kart, medBlokker, proveBilde } from './proveutstyr';

const a = await proveBilde('a');
const b = await proveBilde('b');
let lager: Lager;

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.indexedDB = new IDBFactory();
  lager = new Lager();
});

describe('lagre og hente', () => {
  it('gir dokument og bilder tilbake med ny revisjon', async () => {
    const dokument = medBlokker(avsnitt('Hei'), bildeblokk(a));
    expect(await lager.lagre(dokument, kart(a))).toBe(1);
    const lest = await new Lager().hent(dokument.id);
    expect(lest?.dokument).toEqual({ ...dokument, revisjon: 1 });
    expect(await lest?.bilder.get(a.id)?.blob.text()).toBe('a');
    expect(await lager.liste()).toMatchObject([{ tittel: 'Hei', revisjon: 1, bilder: [a.id] }]);
  });

  it('avviser en eldre revisjon uten å røre den nyeste', async () => {
    const dokument = medBlokker(avsnitt('første'));
    await lager.lagre(dokument, kart());
    await lager.lagre({ ...dokument, revisjon: 1, blokker: [avsnitt('nyest')] }, kart());
    for (const revisjon of [0, 1, 3]) {
      await expect(lager.lagre({ ...dokument, revisjon }, kart())).rejects.toMatchObject({
        arsak: 'konflikt',
      });
    }
    expect((await lager.hent(dokument.id))?.dokument.blokker).toEqual([avsnitt('nyest')]);
  });

  it('skriver ingenting når dokumentet er ugyldig eller et bilde mangler', async () => {
    const dokument = medBlokker(bildeblokk(a), bildeblokk(b));
    await expect(lager.lagre(dokument, kart(a))).rejects.toMatchObject({ arsak: 'ugyldig' });
    const forLang = { ...medBlokker(), tittel: 'x'.repeat(501) };
    await expect(lager.lagre(forLang, kart())).rejects.toMatchObject({ arsak: 'ugyldig' });
    expect(await lager.liste()).toEqual([]);
    expect(await lager.hentBilde(a.id)).toBeUndefined();
  });

  it('skriver ingenting når plassen tar slutt midt i lagringen', async () => {
    const dokument = medBlokker(bildeblokk(a));
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
      this: IDBObjectStore,
      v,
    ) {
      if (this.name === 'oversikt') throw new DOMException('fullt', 'QuotaExceededError');
      return put.call(this, v);
    });
    await expect(lager.lagre(dokument, kart(a))).rejects.toMatchObject({ arsak: 'full' });
    vi.restoreAllMocks();
    expect(await lager.hent(dokument.id)).toBeNull();
    expect(await lager.hentBilde(a.id)).toBeUndefined();
  });

  it('melder fra når lageret ikke kan åpnes, og virker igjen når det kan det', async () => {
    vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => {
      throw new DOMException('sperret', 'SecurityError');
    });
    await expect(lager.liste()).rejects.toMatchObject({ arsak: 'utilgjengelig' });
    expect(await lager.liste()).toEqual([]);
  });
});

describe('papirkurv og rydding', () => {
  it('sletting kan angres', async () => {
    const dokument = medBlokker(bildeblokk(a));
    await lager.lagre(dokument, kart(a));
    await lager.leggIPapirkurv(dokument.id);
    await lager.rydd();
    expect((await lager.info(dokument.id))?.slettet).not.toBeNull();
    await lager.gjenopprett(dokument.id);
    expect((await lager.info(dokument.id))?.slettet).toBeNull();
    expect((await lager.hent(dokument.id))?.bilder.size).toBe(1);
  });

  it('tømmer etter 30 dager, og beholder bilder andre dokumenter bruker', async () => {
    const gammelt = medBlokker(bildeblokk(a), bildeblokk(b));
    const annet = medBlokker(bildeblokk(b));
    await lager.lagre(gammelt, kart(a, b));
    await lager.lagre(annet, kart(b));
    await lager.leggIPapirkurv(gammelt.id, new Date('2026-01-01T12:00:00Z'));
    await lager.rydd(new Date('2026-01-31T11:59:00Z'));
    expect(await lager.hent(gammelt.id)).not.toBeNull();
    await lager.rydd(new Date('2026-01-31T12:01:00Z'));
    expect(await lager.hent(gammelt.id)).toBeNull();
    expect(await lager.hentBilde(a.id)).toBeUndefined();
    expect(await lager.hentBilde(b.id)).toBeDefined();
  });

  it('en fane som angrer etter ryddingen, får bildet lagret på nytt', async () => {
    const dokument = medBlokker(bildeblokk(a));
    await lager.lagre(dokument, kart(a));
    await lager.lagre({ ...dokument, revisjon: 1, blokker: [avsnitt('')] }, kart(a));
    await lager.rydd();
    expect(await lager.hentBilde(a.id)).toBeUndefined();
    await lager.lagre({ ...dokument, revisjon: 2 }, kart(a));
    expect((await lager.hent(dokument.id))?.bilder.size).toBe(1);
  });
});
