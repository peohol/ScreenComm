import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Blokk, Dokument } from '../dokument/skjema';
import { lagArbeidsfil } from './arbeidsfil';
import { Lagringsfeil } from './feil';
import { Lager } from './lager';
import { IkkeLagret, Okt } from './okt';
import { avsnitt, bildeblokk, kart, medBlokker, proveBilde } from './proveutstyr';

/** Som et lite nettleserminne, delt mellom faner. */
function nettleserlager(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (n: string) => data.get(n) ?? null,
    setItem: (n: string, v: string) => void data.set(n, v),
  } as Storage;
}

/** En fane med en redigering som bare holder på innholdet. */
function fane() {
  const lager = new Lager();
  const okt = new Okt(lager, proveBilde);
  let vist: Dokument | null = null;
  okt.koble({
    les: () => vist as Dokument,
    vis: (dokument) => {
      vist = dokument;
    },
  });
  return {
    okt,
    lager,
    skriv(...blokker: Blokk[]) {
      vist = { ...(vist as Dokument), blokker };
      okt.endret();
    },
    innhold: () => vist?.blokker,
    status: () => {
      const { status } = okt.tilstand();
      return status.type === 'feil' ? status.feil.arsak : status.type;
    },
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
  globalThis.indexedDB = new IDBFactory();
  vi.stubGlobal('localStorage', nettleserlager());
  vi.stubGlobal('sessionStorage', undefined);
});

it('lagrer av seg selv etter en pause, og fortsetter samme sted ved retur', async () => {
  const f = fane();
  await f.okt.start();
  expect(f.status()).toBe('urort');
  f.skriv(avsnitt('Hei'));
  expect(f.status()).toBe('lagrer');
  await vi.waitFor(() => expect(f.status()).toBe('lagret'));

  const retur = fane();
  await retur.okt.start();
  expect(retur.innhold()).toEqual([avsnitt('Hei')]);
  expect(retur.status()).toBe('lagret');
});

it('sier ikke «lagret» før det siste som ble skrevet, er med', async () => {
  const f = fane();
  f.skriv(avsnitt('a'));
  const lagring = f.okt.lagreNa();
  f.skriv(avsnitt('ab'));
  await lagring;
  expect(f.status()).toBe('lagrer');
  expect(f.okt.altErLagret).toBe(false);
  await vi.waitFor(() => expect(f.status()).toBe('lagret'));
  expect((await f.lager.hent(f.okt.tilstand().id))?.dokument.blokker).toEqual([avsnitt('ab')]);
});

it('beholder arbeidet ved feil, bytter ikke dokument, og lagrer når det går igjen', async () => {
  const f = fane();
  const lagre = vi.spyOn(f.lager, 'lagre').mockRejectedValue(new Lagringsfeil('full'));
  f.skriv(avsnitt('viktig'));
  await f.okt.lagreNa();
  expect(f.status()).toBe('full');
  await expect(f.okt.nytt()).rejects.toThrow(IkkeLagret);
  const raske = await Promise.allSettled([f.okt.nytt(), f.okt.nytt()]);
  expect(raske.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
  expect(f.innhold()).toEqual([avsnitt('viktig')]);
  expect((await f.okt.lagArbeidsfil()).navn).toBe('viktig.screencomm');

  lagre.mockRestore();
  expect(await f.okt.lagreNa()).toBe(true);
  expect(f.status()).toBe('lagret');
});

it('et bilde uten støtte i lageret kan likevel lastes ned i arbeidsfilen', async () => {
  const f = fane();
  vi.spyOn(indexedDB, 'open').mockImplementation(() => {
    throw new DOMException('sperret', 'SecurityError');
  });
  await f.okt.start();
  expect(f.status()).toBe('utilgjengelig');
  const bilde = await f.okt.leggTilBilde(new Blob(['skjermbilde']));
  f.skriv(bildeblokk(bilde));
  const { fil } = await f.okt.lagArbeidsfil();

  vi.restoreAllMocks();
  const g = fane();
  await g.okt.importer(fil);
  expect(g.status()).toBe('lagret');
  expect(await (await g.okt.hentBilde(bilde.id))?.blob.text()).toBe('skjermbilde');
});

it('to faner: den ene følger med når den ikke har egne endringer', async () => {
  const f = fane();
  f.skriv(avsnitt('en'));
  await f.okt.lagreNa();
  const g = fane();
  await g.okt.start();
  g.skriv(avsnitt('to'));
  await g.okt.lagreNa();
  await vi.waitFor(() => expect(f.innhold()).toEqual([avsnitt('to')]));
  f.skriv(avsnitt('tre'));
  await f.okt.lagreNa();
  expect(f.status()).toBe('lagret');
});

it('to faner med hver sine endringer: ingen overskriver den andre', async () => {
  const f = fane();
  f.skriv(avsnitt('felles'));
  await f.okt.lagreNa();
  const g = fane();
  await g.okt.start();
  f.skriv(avsnitt('fra f'));
  g.skriv(avsnitt('fra g'));
  await g.okt.lagreNa();
  await f.okt.lagreNa();
  expect(f.status()).toBe('konflikt');
  f.skriv(avsnitt('mer fra f'));
  expect(await f.okt.lagreNa()).toBe(false);
  expect(f.status()).toBe('konflikt');

  await f.okt.beholdBegge();
  expect(f.status()).toBe('lagret');
  const lagret = await Promise.all(
    (await f.lager.liste()).map(async ({ id }) => (await f.lager.hent(id))?.dokument),
  );
  expect(lagret.map((d) => d?.blokker)).toEqual(
    expect.arrayContaining([[avsnitt('fra g')], [avsnitt('mer fra f')]]),
  );
  expect(g.innhold()).toEqual([avsnitt('fra g')]);
});

it('konflikt kan løses med den andre versjonen', async () => {
  const f = fane();
  f.skriv(avsnitt('felles'));
  await f.okt.lagreNa();
  const g = fane();
  await g.okt.start();
  f.skriv(avsnitt('fra f'));
  g.skriv(avsnitt('fra g'));
  await g.okt.lagreNa();
  await f.okt.lagreNa();
  await f.okt.brukDenAndre();
  expect(f.innhold()).toEqual([avsnitt('fra g')]);
  expect(f.status()).toBe('lagret');
});

it('rask veksling: siste valg gjelder, og det som skrives imens, havner i riktig dokument', async () => {
  const f = fane();
  const x = medBlokker(avsnitt('x'));
  const y = medBlokker(avsnitt('y'));
  await f.lager.lagre(x, kart());
  await f.lager.lagre(y, kart());
  f.skriv(avsnitt('opprinnelig'));
  const { id } = f.okt.tilstand();
  const hent = f.lager.hent.bind(f.lager);
  vi.spyOn(f.lager, 'hent').mockImplementation(async (hentes) => {
    await new Promise((ja) => setTimeout(ja, hentes === x.id ? 60 : 20));
    return hent(hentes);
  });
  const bytter = [f.okt.apne(x.id), f.okt.apne(y.id)];
  f.skriv(avsnitt('skrevet imens'));
  await Promise.all(bytter);
  expect(f.innhold()).toEqual([avsnitt('y')]);
  expect((await hent(id))?.dokument.blokker).toEqual([avsnitt('skrevet imens')]);
  expect((await hent(x.id))?.dokument.blokker).toEqual([avsnitt('x')]);
});

it('import blir et nytt dokument, også når det samme finnes fra før', async () => {
  const f = fane();
  const a = await proveBilde('a');
  const original = medBlokker(bildeblokk(a));
  await f.lager.lagre(original, kart(a));
  await f.okt.importer(await lagArbeidsfil(original, async () => a));
  expect(f.okt.tilstand().id).not.toBe(original.id);
  expect(await f.lager.liste()).toHaveLength(2);
});

it('sletter det åpne dokumentet med siste endring, slik at angring gir alt tilbake', async () => {
  const f = fane();
  f.skriv(avsnitt('siste ord'));
  const { id } = f.okt.tilstand();
  await f.okt.slett(id);
  expect(f.okt.tilstand().id).not.toBe(id);
  await f.lager.gjenopprett(id);
  await f.okt.apne(id);
  expect(f.innhold()).toEqual([avsnitt('siste ord')]);
});

it('slettes dokumentet for godt i en annen fane, sier ikke denne «lagret»', async () => {
  const f = fane();
  const a = await f.okt.leggTilBilde(new Blob(['a']));
  f.skriv(avsnitt('åpent her'), bildeblokk(a));
  await f.okt.lagreNa();
  const { id } = f.okt.tilstand();
  const g = fane();
  await g.okt.slett(id);
  await vi.waitFor(() => expect(f.okt.tilstand().iPapirkurv).toBe(true));
  await g.okt.gjenopprett(id);
  await vi.waitFor(() => expect(f.okt.tilstand().iPapirkurv).toBe(false));
  expect(f.status()).toBe('lagret');

  await g.okt.slettForGodt(id);
  await vi.waitFor(() => expect(f.status()).toBe('slettet'));
  expect(f.okt.altErLagret).toBe(false);
  // Kommer ikke tilbake av seg selv, og forsvinner ikke uten at brukeren har valgt det.
  await expect(f.okt.nytt()).rejects.toThrow(IkkeLagret);
  expect(await f.lager.hent(id)).toBeNull();

  await f.okt.provIgjen();
  expect(f.status()).toBe('lagret');
  expect((await f.lager.hent(id))?.bilder.size).toBe(1);
});

it('den som skriver videre i et slettet dokument, beholder det', async () => {
  const f = fane();
  f.skriv(avsnitt('før'));
  await f.okt.lagreNa();
  await fane().okt.slettForGodt(f.okt.tilstand().id);
  await vi.waitFor(() => expect(f.status()).toBe('slettet'));
  f.skriv(avsnitt('etter'));
  await vi.waitFor(() => expect(f.status()).toBe('lagret'));
  expect((await f.lager.hent(f.okt.tilstand().id))?.dokument.blokker).toEqual([avsnitt('etter')]);
});

it('forkast gjelder også når det åpne dokumentet slettes', async () => {
  const f = fane();
  f.skriv(avsnitt('lagret'));
  await f.okt.lagreNa();
  const { id } = f.okt.tilstand();
  const lagre = vi.spyOn(f.lager, 'lagre').mockRejectedValue(new Lagringsfeil('utilgjengelig'));
  f.skriv(avsnitt('ikke lagret'));
  await expect(f.okt.slett(id)).rejects.toThrow(IkkeLagret);
  await f.okt.slett(id, { forkast: true });
  expect(f.okt.tilstand().id).not.toBe(id);
  expect((await f.lager.info(id))?.slettet).not.toBeNull();
  lagre.mockRestore();
});

it('prøver oppstarten på nytt etter en forbigående feil', async () => {
  const f = fane();
  f.skriv(avsnitt('forrige'));
  await f.okt.lagreNa();
  const g = fane();
  vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => {
    throw new DOMException('sperret', 'SecurityError');
  });
  await g.okt.start();
  expect(g.status()).toBe('utilgjengelig');
  await g.okt.provIgjen();
  expect(g.status()).toBe('lagret');
  expect(g.innhold()).toEqual([avsnitt('forrige')]);
});

it('husker det forrige dokumentet når fanen skjules eller lukkes etter en mislykket oppstart', async () => {
  const f = fane();
  f.skriv(avsnitt('forrige'));
  await f.okt.lagreNa();
  const g = fane();
  const dokument = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
  const vindu = Object.assign(new EventTarget(), { document: dokument });
  g.okt.festTil(vindu as unknown as Window);
  vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => {
    throw new DOMException('sperret', 'SecurityError');
  });
  await g.okt.start();
  dokument.dispatchEvent(new Event('visibilitychange'));
  vindu.dispatchEvent(new Event('beforeunload'));

  const ny = fane();
  await ny.okt.start();
  expect(ny.innhold()).toEqual([avsnitt('forrige')]);
  await g.okt.provIgjen();
  expect(g.innhold()).toEqual([avsnitt('forrige')]);

  // Når noe er åpnet, huskes det som vanlig.
  await g.okt.nytt();
  g.skriv(avsnitt('neste'));
  await g.okt.lagreNa();
  const siste = fane();
  await siste.okt.start();
  expect(siste.innhold()).toEqual([avsnitt('neste')]);
});

it('svarer ikke lageret ved oppstart, får brukeren vite det og kan prøve igjen', async () => {
  const f = fane();
  f.skriv(avsnitt('forrige'));
  await f.okt.lagreNa();
  const g = fane();
  let slipp = () => {};
  const info = g.lager.info.bind(g.lager);
  vi.spyOn(g.lager, 'info').mockImplementationOnce(async (id) => {
    await new Promise<void>((ja) => {
      slipp = ja;
    });
    return info(id);
  });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const start = g.okt.start();
  await vi.advanceTimersByTimeAsync(3_000);
  vi.useRealTimers();
  await start;
  expect(g.status()).toBe('utilgjengelig');
  // Et sent svar bytter ikke ut arket av seg selv.
  slipp();
  await new Promise((ja) => setTimeout(ja, 20));
  expect(g.innhold()).not.toEqual([avsnitt('forrige')]);
  await g.okt.provIgjen();
  expect(g.innhold()).toEqual([avsnitt('forrige')]);
});

it('«prøv igjen» gir et tomt ark når det ikke er noe å åpne', async () => {
  const f = fane();
  vi.spyOn(indexedDB, 'open').mockImplementationOnce(() => {
    throw new DOMException('sperret', 'SecurityError');
  });
  await f.okt.start();
  expect(f.status()).toBe('utilgjengelig');
  await f.okt.provIgjen();
  expect(f.status()).toBe('urort');
});

it('en ugyldig endring lagres ikke, og angring løser det', async () => {
  const f = fane();
  f.skriv(avsnitt('gyldig'));
  await f.okt.lagreNa();
  f.okt.settTittel('x'.repeat(501));
  await f.okt.lagreNa();
  expect(f.status()).toBe('ugyldig');
  f.okt.settTittel('kort');
  await vi.waitFor(() => expect(f.status()).toBe('lagret'));
  expect((await f.lager.hent(f.okt.tilstand().id))?.dokument.tittel).toBe('kort');
});

it('sletting for godt lagrer på nytt når lagringen som var i gang, feilet', async () => {
  const f = fane();
  f.skriv(avsnitt('gammelt'));
  await f.okt.lagreNa();
  const { id } = f.okt.tilstand();
  await f.okt.nytt();
  f.skriv(avsnitt('nytt'));
  // Lagringen begynte mens lageret var fullt, og svaret kommer først etter slettingen.
  let full = () => {};
  vi.spyOn(f.lager, 'lagre').mockImplementationOnce(
    () =>
      new Promise((_, nei) => {
        full = () => nei(new Lagringsfeil('full'));
      }),
  );
  const forste = f.okt.lagreNa();
  const sletting = f.okt.slettForGodt(id);
  await vi.waitFor(async () => expect(await f.lager.info(id)).toBeUndefined());
  full();
  expect(await forste).toBe(false);
  await sletting;
  expect(f.status()).toBe('lagret');
});
