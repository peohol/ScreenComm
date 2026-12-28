import { nyId, nyttDokument } from '../dokument/lag';
import { Dokumentfeil } from '../dokument/les';
import type { Dokument } from '../dokument/skjema';
import { filnavn, visningstittel } from '../dokument/tittel';
import { ARBEIDSFILENDELSE, lagArbeidsfil, lesArbeidsfil } from './arbeidsfil';
import { Bildefeil, type Bildekilde, lagBildekilde } from './bildekilde';
import { type Lagringsarsak, Lagringsfeil, somLagringsfeil } from './feil';
import type { Lager, Lagret } from './lager';
import { beOmVarigPlass, lesSist, type Posisjon, skrivSist } from './nettleser';

export interface Redigering {
  /** Kalles bare når innholdet faktisk trengs. Id, tittel, revisjon og tider eier økten. */
  les(): Pick<Dokument, 'retning' | 'blokker'>;
  /** Viser et annet dokument og nullstiller angrehistorikken. */
  vis(dokument: Dokument, posisjon: Posisjon | null): void;
  posisjon?(): Posisjon;
}

export type Lagringsstatus =
  /** Nytt og urørt. Ingenting er lagret, og ingenting kan gå tapt. */
  | { type: 'urort' }
  /** Endret, men ikke bekreftet lagret ennå. */
  | { type: 'lagrer' }
  | { type: 'lagret' }
  | { type: 'feil'; feil: Lagringsfeil };

export interface Oktbilde {
  id: string;
  tittel: string;
  status: Lagringsstatus;
  /** Bilder dokumentet viser til, men som ikke lenger finnes i lageret. */
  manglendeBilder: number;
  /** En annen fane har lagt dokumentet i papirkurven. */
  iPapirkurv: boolean;
  /** Hvorfor det forrige dokumentet ikke kunne åpnes ved oppstart. */
  oppstartsfeil: string | null;
}

/** Lagringen feiler, så et bytte ville kastet arbeidet i denne fanen. */
export class IkkeLagret extends Error {
  override name = 'IkkeLagret';
}

const TIDER = {
  /** Så lenge ventes det på en pause i skrivingen … */
  pause: 400,
  /** … men aldri lenger enn dette fra første endring. */
  lengst: 2_000,
  /** Første nye forsøk etter en feil. Deretter dobles ventetiden. */
  nyttForsok: 5_000,
  lengsteNyttForsok: 60_000,
  oppstart: 3_000,
} as const;

/**
 * Det åpne dokumentet: bildene i minnet, autolagring og bytte av dokument. Lagring skjer én om
 * gangen, og et dokument byttes aldri ut før det som står på arket er bekreftet lagret.
 */
export class Okt {
  private dokument = nyttDokument();
  private bilder = new Map<string, Bildekilde>();
  private adresser = new Map<string, string>();
  /** Bilder som er limt inn, men ikke er kommet på arket ennå. */
  private readonly klargjores = new Set<Promise<unknown>>();
  private redigering: Redigering | null = null;
  /** Øker for hver endring. Alt er lagret når den er lik `lagretEndring`. */
  private endring = 0;
  private lagretEndring = 0;
  private pagaende: Promise<boolean> | null = null;
  private bytte = 0;
  private klokke: ReturnType<typeof setTimeout> | undefined;
  private frist = 0;
  private feilPaRad = 0;
  /** Det forrige dokumentet er ikke åpnet ennå, fordi lageret ikke svarte. */
  private oppstartFeilet = false;
  private bilde: Oktbilde;
  private readonly lyttere = new Set<() => void>();

  constructor(
    readonly lager: Lager,
    private readonly lagBilde = lagBildekilde,
  ) {
    this.bilde = {
      id: this.dokument.id,
      tittel: '',
      status: { type: 'urort' },
      manglendeBilder: 0,
      iPapirkurv: false,
      oppstartsfeil: null,
    };
    lager.lytt(({ id, her }) => {
      if (!her && id === this.dokument.id) void this.hentNyere();
    });
  }

  // --- Tilstand for grensesnittet (passer useSyncExternalStore) ---

  readonly lytt = (lytter: () => void): (() => void) => {
    this.lyttere.add(lytter);
    return () => this.lyttere.delete(lytter);
  };

  readonly tilstand = (): Oktbilde => this.bilde;

  private oppdater(endret: Partial<Oktbilde>): void {
    this.bilde = { ...this.bilde, ...endret };
    for (const lytter of this.lyttere) lytter();
  }

  // --- Redigering ---

  koble(redigering: Redigering): () => void {
    this.redigering = redigering;
    redigering.vis(this.dokument, this.sistePosisjon());
    return () => {
      if (this.redigering !== redigering) return;
      this.dokument = this.aktivt();
      this.redigering = null;
    };
  }

  /** Meldes for hver endring. Selve lagringen venter på en liten pause. */
  endret(): void {
    (globalThis as any).logg?.('endret', new Error().stack);
    this.endring += 1;
    // En konflikt må avgjøres av brukeren. Til da endrer verken status eller lager seg.
    if (this.har('konflikt')) return;
    // En feil blir stående til lagringen faktisk har lyktes. Den som skriver videre i et slettet
    // dokument, vil derimot beholde det.
    const { type } = this.bilde.status;
    if (this.har('slettet') || (type !== 'lagrer' && type !== 'feil'))
      this.oppdater({ status: { type: 'lagrer' } });
    const na = Date.now();
    if (!this.klokke || this.feilPaRad > 0) this.frist = na + TIDER.lengst;
    this.planlegg(Math.min(TIDER.pause, Math.max(0, this.frist - na)));
  }

  settTittel(tittel: string): void {
    if (tittel === this.dokument.tittel) return;
    this.dokument = { ...this.dokument, tittel };
    this.oppdater({ tittel });
    this.endret();
  }

  /** Dokumentet slik det er akkurat nå, også det som ikke er lagret. */
  aktivt(): Dokument {
    const innhold = this.redigering?.les();
    if (!innhold) return this.dokument;
    return { ...this.dokument, retning: innhold.retning, blokker: innhold.blokker };
  }

  // --- Bilder ---

  /** Bildet blir liggende til dokumentet lukkes, slik at angrehistorikken alltid finner det. */
  async leggTilBilde(fil: Blob): Promise<Bildekilde> {
    const arbeid = this.lagBilde(fil);
    this.klargjores.add(arbeid);
    const kilde = await arbeid.finally(() => this.klargjores.delete(arbeid));
    const finnes = this.bilder.get(kilde.id);
    if (!finnes) this.bilder.set(kilde.id, kilde);
    return finnes ?? kilde;
  }

  async hentBilde(id: string): Promise<Bildekilde | undefined> {
    return this.bilder.get(id) ?? (await this.lager.hentBilde(id));
  }

  async hentOriginal(id: string): Promise<Blob> {
    const bilde = await this.hentBilde(id);
    if (!bilde) throw new Bildefeil('Et bilde i dokumentet finnes ikke lenger i nettleseren.');
    return bilde.blob;
  }

  /** Adresse for visning. Den gjelder til dokumentet lukkes. Tom når bildet mangler. */
  bildeadresse(id: string): string {
    const finnes = this.adresser.get(id);
    if (finnes) return finnes;
    const blob = this.bilder.get(id)?.blob;
    if (!blob) return '';
    const adresse = URL.createObjectURL(blob);
    this.adresser.set(id, adresse);
    return adresse;
  }

  // --- Lagring ---

  private har(arsak: Lagringsarsak): boolean {
    const { status } = this.bilde;
    return status.type === 'feil' && status.feil.arsak === arsak;
  }

  /** Et nytt, tomt ark ingen har skrevet på. */
  private get erUrort(): boolean {
    return this.endring === 0 && this.dokument.revisjon === 0;
  }

  get altErLagret(): boolean {
    return this.endring === this.lagretEndring;
  }

  /** Et bilde som nettopp er limt inn, skal med i dokumentet det ble limt inn i. */
  private async ventPaBilder(): Promise<void> {
    while (this.klargjores.size > 0) {
      await Promise.allSettled(this.klargjores);
      // Redigeringen setter inn bildet, og begynner eventuelt på det neste, rett etterpå.
      await new Promise((ja) => setTimeout(ja));
    }
  }

  private planlegg(om: number): void {
    clearTimeout(this.klokke);
    this.klokke = setTimeout(() => void this.lagreNa(), om);
  }

  /**
   * Lagrer det som står på arket nå. Usant når det feilet. Kommer det nye endringer underveis,
   * er de med i neste lagring, så kontroller `altErLagret` når det er avgjørende.
   */
  lagreNa(): Promise<boolean> {
    clearTimeout(this.klokke);
    this.klokke = undefined;
    this.pagaende ??= this.lagreEn().finally(() => {
      this.pagaende = null;
      if (!this.altErLagret && !this.klokke && this.bilde.status.type !== 'feil') {
        this.planlegg(TIDER.pause);
      }
    });
    return this.pagaende;
  }

  private async lagreEn(): Promise<boolean> {
    if (this.altErLagret) return true;
    // Begge deler må brukeren avgjøre. Ellers ville et slettet dokument kommet tilbake av seg selv.
    if (this.har('konflikt') || this.har('slettet')) return false;
    const endring = this.endring;
    const dokument = { ...this.aktivt(), endret: new Date().toISOString() };
    try {
      const revisjon = await this.lager.lagre(dokument, this.bilder);
      this.dokument = { ...this.dokument, revisjon, endret: dokument.endret };
    } catch (opphav) {
      this.lagringFeilet(somLagringsfeil(opphav));
      return false;
    }
    this.lagretEndring = endring;
    this.feilPaRad = 0;
    this.oppstartFeilet = false;
    this.oppdater({
      status: { type: this.altErLagret ? 'lagret' : 'lagrer' },
      iPapirkurv: false,
    });
    this.huskSist();
    void beOmVarigPlass();
    return true;
  }

  /** Når brukeren selv ber om det: prøver oppstarten på nytt, eller lagrer uansett årsak til feilen. */
  async provIgjen(): Promise<void> {
    (globalThis as any).logg?.('provIgjen', this.oppstartFeilet, this.endring, this.dokument.revisjon, this.bytte);
    if (this.oppstartFeilet && this.erUrort) {
      await this.apneSiste(this.bytte);
      return;
    }
    if (this.har('slettet')) this.oppdater({ status: { type: 'lagrer' } });
    await this.lagreNa();
  }

  private lagringFeilet(feil: Lagringsfeil): void {
    this.oppdater({ status: { type: 'feil', feil } });
    // Et ugyldig dokument blir ikke gyldig av å vente, og en konflikt må brukeren avgjøre.
    if (feil.arsak === 'konflikt' || feil.arsak === 'ugyldig') return;
    this.planlegg(Math.min(TIDER.nyttForsok * 2 ** this.feilPaRad, TIDER.lengsteNyttForsok));
    this.feilPaRad += 1;
  }

  // --- Flere faner ---

  /**
   * Viser det en annen fane har lagret, når denne ikke har egne endringer som ville gått tapt.
   * Er dokumentet slettet der, får brukeren vite det i stedet for at det fortsatt står «Lagret».
   */
  async hentNyere(): Promise<void> {
    const { id } = this.dokument;
    const bytte = this.bytte;
    try {
      const info = await this.lager.info(id);
      if (bytte !== this.bytte) return;
      if (!info) {
        // Uferdige endringer lagres straks, og da kommer dokumentet tilbake.
        if (this.dokument.revisjon === 0 || !this.altErLagret || this.pagaende) return;
        this.endring += 1;
        this.oppdater({ status: { type: 'feil', feil: new Lagringsfeil('slettet') } });
        return;
      }
      const iPapirkurv = info.slettet !== null;
      if (iPapirkurv !== this.bilde.iPapirkurv) this.oppdater({ iPapirkurv });
      if (info.revisjon <= this.dokument.revisjon) return;
      const lagret = await this.lager.hent(id);
      await this.ventPaBilder();
      if (!lagret || bytte !== this.bytte || this.pagaende) return;
      if (!this.altErLagret) this.lagringFeilet(new Lagringsfeil('konflikt'));
      else if (lagret.dokument.revisjon > this.dokument.revisjon) {
        this.settInn(lagret, this.redigering?.posisjon?.() ?? null);
      }
    } catch {
      // Neste lagring kontrollerer revisjonen uansett.
    }
  }

  /** Løser en konflikt uten tap: det som står her, blir et eget dokument. */
  async beholdBegge(): Promise<void> {
    const dokument = this.aktivt();
    this.bytte += 1;
    this.dokument = {
      ...dokument,
      id: nyId(),
      revisjon: 0,
      tittel: `${visningstittel(dokument).slice(0, 490)} (kopi)`,
    };
    this.oppdater({
      id: this.dokument.id,
      tittel: this.dokument.tittel,
      status: { type: 'lagrer' },
      iPapirkurv: false,
    });
    this.endring += 1;
    await this.lagreNa();
  }

  /** Løser en konflikt ved å forkaste det som står i denne fanen. */
  brukDenAndre(): Promise<void> {
    return this.apne(this.dokument.id, { forkast: true });
  }

  // --- Åpne og bytte ---

  /**
   * Åpner dokumentet brukeren holdt på med sist, ellers det nyeste, ellers et tomt ark. Vis arket
   * når løftet er innfridd. Svarer ikke lageret, begynner brukeren på et tomt ark i stedet for å
   * vente. Det blir ikke byttet ut senere, uten at brukeren ber om det med `provIgjen`.
   */
  async start(): Promise<void> {
    let ventet: ReturnType<typeof setTimeout> | undefined;
    const tidsgrense = new Promise<void>((ja) => {
      ventet = setTimeout(() => {
        this.bytte += 1;
        this.oppstartenFeilet(new Lagringsfeil('utilgjengelig'));
        ja();
      }, TIDER.oppstart);
    });
    await Promise.race([this.apneSiste(this.bytte), tidsgrense]);
    clearTimeout(ventet);
    this.lager.rydd().catch(() => {});
  }

  private async apneSiste(bytte: number): Promise<void> {
    try {
      const sist = lesSist();
      const id = sist?.id ?? (await this.lager.liste()).find((d) => !d.slettet)?.id;
      const info = id && (await this.lager.info(id));
      (globalThis as any).logg?.('apneSiste', JSON.stringify(sist), JSON.stringify(info), bytte, this.bytte);
      if (bytte !== this.bytte) return;
      if (info && !info.slettet) await this.apne(info.id);
      else if (this.oppstartFeilet && this.erUrort) {
        // Lageret svarer igjen, men det er ikke noe å åpne.
        this.oppstartFeilet = false;
        this.oppdater({ status: { type: 'urort' } });
      }
    } catch (feil) {
      if (feil instanceof Dokumentfeil) this.oppdater({ oppstartsfeil: feil.message });
      else if (feil instanceof Lagringsfeil) this.oppstartenFeilet(feil);
      else throw feil;
    }
  }

  private oppstartenFeilet(feil: Lagringsfeil): void {
    (globalThis as any).logg?.('oppstartenFeilet', feil.arsak, String(feil.cause));
    // Et sent svar skal ikke endre statusen til noe brukeren har begynt på i mellomtiden.
    if (!this.erUrort) return;
    this.oppstartFeilet = true;
    this.oppdater({ status: { type: 'feil', feil } });
  }

  /** @param valg.forkast åpner selv om det som står på arket ikke lar seg lagre. */
  async apne(id: string, valg?: { forkast: boolean }): Promise<void> {
    if (id === this.dokument.id && !valg?.forkast) return;
    await this.byttTil(async () => {
      const lagret = await this.lager.hent(id);
      if (!lagret) throw new Dokumentfeil('ugyldig', 'Dokumentet finnes ikke lenger.');
      return lagret;
    }, valg);
  }

  async nytt(valg?: { forkast: boolean }): Promise<void> {
    await this.byttTil(async () => ({ dokument: nyttDokument(), bilder: new Map() }), valg);
  }

  /** Åpner en arbeidsfil som et nytt dokument, og lagrer det. */
  async importer(fil: Blob, valg?: { forkast: boolean }): Promise<void> {
    if (!(await this.byttTil(() => lesArbeidsfil(fil, this.lagBilde), valg))) return;
    this.endret();
    await this.lagreNa();
  }

  /** Usant når brukeren valgte et annet dokument før dette var klart. Det siste valget gjelder. */
  private async byttTil(hent: () => Promise<Lagret>, valg = { forkast: false }): Promise<boolean> {
    this.bytte += 1;
    const bytte = this.bytte;
    const neste = await hent();
    // Lagres etter hentingen, så det brukeren rakk å skrive imens, også er med.
    while (!valg.forkast) {
      await this.ventPaBilder();
      if (this.altErLagret) break;
      if (await this.lagreNa()) continue;
      if (bytte !== this.bytte) return false;
      throw new IkkeLagret();
    }
    if (valg.forkast) await this.pagaende;
    if (bytte !== this.bytte) return false;
    this.settInn(neste, this.sistePosisjon(neste.dokument.id));
    // En annen fane kan ha lagret mens vi hentet.
    void this.hentNyere();
    return true;
  }

  /** Alt skjer i ett, uten venting, slik at ingen endring kan havne i feil dokument. */
  private settInn({ dokument, bilder }: Lagret, posisjon: Posisjon | null): void {
    (globalThis as any).logg?.('settInn', dokument.id, dokument.tittel);
    clearTimeout(this.klokke);
    this.klokke = undefined;
    this.feilPaRad = 0;
    this.oppstartFeilet = false;
    for (const adresse of this.adresser.values()) URL.revokeObjectURL(adresse);
    this.adresser.clear();
    this.dokument = dokument;
    this.bilder = new Map(bilder);
    this.endring = 0;
    this.lagretEndring = 0;
    const ider = new Set(
      dokument.blokker.flatMap((b) => (b.type === 'illustrasjon' ? [b.bildeId] : [])),
    );
    this.oppdater({
      id: dokument.id,
      tittel: dokument.tittel,
      status: { type: dokument.revisjon > 0 ? 'lagret' : 'urort' },
      manglendeBilder: [...ider].filter((id) => !bilder.has(id)).length,
      iPapirkurv: false,
      oppstartsfeil: null,
    });
    this.redigering?.vis(dokument, posisjon);
    this.huskSist();
  }

  // --- Papirkurv ---

  /** Legger dokumentet i papirkurven. Er det åpent, vises et nytt, tomt ark. */
  async slett(id: string, valg?: { forkast: boolean }): Promise<void> {
    if (id === this.dokument.id) await this.nytt(valg);
    await this.lager.leggIPapirkurv(id);
  }

  async gjenopprett(id: string): Promise<void> {
    await this.lager.gjenopprett(id);
    if (id === this.dokument.id) await this.hentNyere();
  }

  /** Virker også når plassen er full, og lagrer da det åpne dokumentet i plassen som ble ledig. */
  async slettForGodt(id: string): Promise<void> {
    // Brukeren har bekreftet at nettopp dette dokumentet skal bort.
    if (id === this.dokument.id) await this.nytt({ forkast: true });
    await this.lager.slettForGodt(id);
    if (!this.altErLagret) await this.lagreNa();
  }

  // --- Arbeidsfil ---

  /** Lages av det som står på arket nå, også når lagringen feiler. */
  async lagArbeidsfil(): Promise<{ fil: Blob; navn: string }> {
    const dokument = this.aktivt();
    try {
      const fil = await lagArbeidsfil(dokument, (id) => this.hentBilde(id));
      return { fil, navn: filnavn(visningstittel(dokument), ARBEIDSFILENDELSE) };
    } catch (feil) {
      throw feil instanceof Dokumentfeil ? new Lagringsfeil('ugyldig', feil) : feil;
    }
  }

  // --- Nettleseren ---

  /** Lagrer når fanen skjules, og advarer bare når noe faktisk ikke er lagret. */
  festTil(vindu: Window): () => void {
    const synlighet = () => {
      if (vindu.document.visibilityState === 'hidden') {
        this.huskSist();
        if (!this.altErLagret) void this.lagreNa();
      } else {
        // En fane som har vært satt på vent, kan ha gått glipp av meldinger fra andre faner.
        void this.hentNyere();
      }
    };
    const forLukking = (hendelse: BeforeUnloadEvent) => {
      this.huskSist();
      if (this.altErLagret && this.klargjores.size === 0) return;
      void this.lagreNa();
      hendelse.preventDefault();
    };
    vindu.document.addEventListener('visibilitychange', synlighet);
    vindu.addEventListener('beforeunload', forLukking);
    return () => {
      vindu.document.removeEventListener('visibilitychange', synlighet);
      vindu.removeEventListener('beforeunload', forLukking);
    };
  }

  private huskSist(): void {
    // Det tomme arket etter en mislykket oppstart er ikke det brukeren holdt på med.
    if (this.oppstartFeilet) return;
    skrivSist({ id: this.dokument.id, posisjon: this.redigering?.posisjon?.() ?? null });
  }

  private sistePosisjon(id = this.dokument.id): Posisjon | null {
    const sist = lesSist();
    return sist?.id === id ? sist.posisjon : null;
  }
}
