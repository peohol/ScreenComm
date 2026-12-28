import { lesDokument } from '../dokument/les';
import { illustrasjoner } from '../dokument/nummerering';
import type { Dokument } from '../dokument/skjema';
import { visningstittel } from '../dokument/tittel';
import type { Bildekilde } from './bildekilde';
import { Lagringsfeil, somLagringsfeil } from './feil';
import { tellPlassPaNytt } from './nettleser';

/** Det dokumentlisten trenger, slik at den kan vises uten å lese dokumentene. */
export interface Dokumentinfo {
  id: string;
  revisjon: number;
  tittel: string;
  endret: string;
  /** Når dokumentet ble lagt i papirkurven. */
  slettet: string | null;
  bilder: string[];
}

export interface Lagret {
  dokument: Dokument;
  bilder: Map<string, Bildekilde>;
}

/** `her` er sant når endringen ble gjort i denne fanen. */
export type Lagerlytter = (endring: { id: string; her: boolean }) => void;

const BASE = 'screencomm';
const BASEVERSJON = 1;
const PAPIRKURV_DAGER = 30;
const ALLE = ['dokumenter', 'oversikt', 'bilder'] as const;
type Samling = (typeof ALLE)[number];

const svar = <T>(foresporsel: IDBRequest<T>): Promise<T> =>
  new Promise((ja, nei) => {
    foresporsel.onsuccess = () => ja(foresporsel.result);
    foresporsel.onerror = () => nei(foresporsel.error);
  });

export const bildeIder = (dokument: Pick<Dokument, 'blokker'>): Set<string> =>
  new Set(illustrasjoner(dokument.blokker).map((i) => i.bildeId));

/**
 * Dokumenter og bilder i IndexedDB. Hver metode er én transaksjon: enten er alt skrevet når løftet
 * innfris, eller ingenting. Alle feil er `Lagringsfeil`, unntatt `Dokumentfeil` fra `hent`.
 */
export class Lager {
  private base: Promise<IDBDatabase> | null = null;
  private readonly lyttere = new Set<Lagerlytter>();
  private readonly kanal =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(BASE);

  constructor() {
    if (this.kanal) {
      this.kanal.onmessage = ({ data }) => this.varsle({ id: String(data), her: false });
    }
  }

  lytt(lytter: Lagerlytter): () => void {
    this.lyttere.add(lytter);
    return () => this.lyttere.delete(lytter);
  }

  /** Nyeste først, papirkurven medregnet. */
  async liste(): Promise<Dokumentinfo[]> {
    const alle = await this.transaksjon(['oversikt'], 'readonly', (hent) =>
      svar<Dokumentinfo[]>(hent('oversikt').getAll()),
    );
    return alle.sort((a, b) => b.endret.localeCompare(a.endret));
  }

  info(id: string): Promise<Dokumentinfo | undefined> {
    return this.transaksjon(['oversikt'], 'readonly', (hent) => svar(hent('oversikt').get(id)));
  }

  /** Mangler et bilde i lageret, mangler det også i svaret. Dokumentet åpnes likevel. */
  async hent(id: string): Promise<Lagret | null> {
    const funnet = await this.transaksjon(['dokumenter', 'bilder'], 'readonly', async (hent) => {
      const dokument = await svar<unknown>(hent('dokumenter').get(id));
      if (!dokument) return null;
      // Skadede dokumenter stoppes først i lesDokument under, så her må ingenting antas.
      const blokker = (dokument as Partial<Dokument>).blokker;
      const ider = Array.isArray(blokker) ? bildeIder({ blokker }) : new Set<string>();
      const bilder = await Promise.all(
        [...ider].map((bilde) => svar<Bildekilde | undefined>(hent('bilder').get(bilde))),
      );
      return { dokument, bilder: new Map(bilder.flatMap((b) => (b ? [[b.id, b]] : []))) };
    });
    return funnet && { ...funnet, dokument: lesDokument(funnet.dokument) };
  }

  async hentBilde(id: string): Promise<Bildekilde | undefined> {
    return this.transaksjon(['bilder'], 'readonly', (hent) => svar(hent('bilder').get(id)));
  }

  /**
   * Lagrer når `dokument.revisjon` fortsatt er den nyeste, og gir tilbake den nye revisjonen.
   * Bilder lageret mangler, hentes fra `bilder`. Er dokumentet slettet i mellomtiden, kommer det
   * tilbake: den som lagrer, arbeider med det nå.
   */
  async lagre(dokument: Dokument, bilder: ReadonlyMap<string, Bildekilde>): Promise<number> {
    const revisjon = dokument.revisjon + 1;
    let nytt: Dokument;
    try {
      nytt = lesDokument({ ...dokument, revisjon });
    } catch (feil) {
      throw new Lagringsfeil('ugyldig', feil);
    }
    const ider = bildeIder(nytt);
    await this.transaksjon(ALLE, 'readwrite', async (hent) => {
      const forrige = await svar<Dokumentinfo | undefined>(hent('oversikt').get(nytt.id));
      if (forrige && forrige.revisjon !== dokument.revisjon) throw new Lagringsfeil('konflikt');
      await Promise.all(
        [...ider].map(async (id) => {
          if (await svar(hent('bilder').getKey(id))) return;
          const kilde = bilder.get(id);
          if (kilde) hent('bilder').put(kilde);
          // Var bildet borte fra før, skal ikke det hindre at resten av arbeidet lagres.
          else if (!forrige?.bilder.includes(id)) throw new Lagringsfeil('ugyldig');
        }),
      );
      const info: Dokumentinfo = {
        id: nytt.id,
        revisjon,
        tittel: visningstittel(nytt),
        endret: nytt.endret,
        slettet: null,
        bilder: [...ider],
      };
      hent('dokumenter').put(nytt);
      hent('oversikt').put(info);
    });
    this.meld(nytt.id);
    return revisjon;
  }

  leggIPapirkurv(id: string, na = new Date()): Promise<void> {
    return this.settSlettet(id, na.toISOString());
  }

  gjenopprett(id: string): Promise<void> {
    return this.settSlettet(id, null);
  }

  async slettForGodt(id: string): Promise<void> {
    await this.fjern((info) => info.id === id);
    this.meld(id);
  }

  /** Tømmer det som har ligget lenge i papirkurven, og bilder ingen dokumenter bruker. */
  rydd(na = new Date()): Promise<void> {
    const grense = new Date(na.getTime() - PAPIRKURV_DAGER * 86_400_000).toISOString();
    return this.fjern((info) => info.slettet !== null && info.slettet < grense);
  }

  /**
   * Bilder tas bare vekk når ingen gjenværende dokumenter viser til dem. En fane som har bildet i
   * angrehistorikken, har det i minnet, og `lagre` legger det tilbake.
   */
  private async fjern(skalBort: (info: Dokumentinfo) => boolean): Promise<void> {
    await this.transaksjon(ALLE, 'readwrite', async (hent) => {
      const iBruk = new Set<string>();
      for (const info of await svar<Dokumentinfo[]>(hent('oversikt').getAll())) {
        if (skalBort(info)) {
          hent('oversikt').delete(info.id);
          hent('dokumenter').delete(info.id);
        } else {
          for (const bilde of info.bilder) iBruk.add(bilde);
        }
      }
      for (const bilde of await svar(hent('bilder').getAllKeys())) {
        if (!iBruk.has(bilde as string)) hent('bilder').delete(bilde);
      }
    });
    await tellPlassPaNytt();
  }

  private async settSlettet(id: string, slettet: string | null): Promise<void> {
    await this.transaksjon(['oversikt'], 'readwrite', async (hent) => {
      const info = await svar<Dokumentinfo | undefined>(hent('oversikt').get(id));
      if (info) hent('oversikt').put({ ...info, slettet });
    });
    this.meld(id);
  }

  private meld(id: string): void {
    this.varsle({ id, her: true });
    this.kanal?.postMessage(id);
  }

  private varsle(endring: Parameters<Lagerlytter>[0]): void {
    for (const lytter of this.lyttere) lytter(endring);
  }

  private async transaksjon<T>(
    samlinger: readonly Samling[],
    modus: 'readonly' | 'readwrite',
    arbeid: (hent: (samling: Samling) => IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    let transaksjon: IDBTransaction | undefined;
    try {
      const base = await this.apne();
      // «strict»: «Lagret» skal bety at det er skrevet til disken, ikke bare lagt i kø.
      const t = base.transaction(samlinger, modus, { durability: 'strict' });
      transaksjon = t;
      const ferdig = new Promise<void>((ja, nei) => {
        t.oncomplete = () => ja();
        t.onabort = () => nei(t.error ?? new DOMException('Avbrutt', 'AbortError'));
      });
      ferdig.catch(() => {});
      const resultat = await arbeid((samling) => t.objectStore(samling));
      await ferdig;
      return resultat;
    } catch (feil) {
      const opphav = transaksjon?.error ?? feil;
      try {
        transaksjon?.abort();
      } catch {
        // Allerede avsluttet.
      }
      throw somLagringsfeil(feil instanceof Lagringsfeil ? feil : opphav);
    }
  }

  private apne(): Promise<IDBDatabase> {
    this.base ??= this.apneNy().catch((feil) => {
      this.base = null;
      throw feil;
    });
    return this.base;
  }

  private async apneNy(): Promise<IDBDatabase> {
    const foresporsel = indexedDB.open(BASE, BASEVERSJON);
    foresporsel.onupgradeneeded = () => {
      for (const samling of ALLE) {
        foresporsel.result.createObjectStore(samling, { keyPath: 'id' });
      }
    };
    const base = await svar(foresporsel);
    const glem = () => {
      this.base = null;
    };
    // Slipp til en nyere utgave av appen, og åpne på nytt hvis nettstedsdata blir ryddet.
    base.onversionchange = () => {
      base.close();
      glem();
    };
    base.onclose = glem;
    return base;
  }
}
