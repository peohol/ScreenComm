import {
  ark as arkmal,
  liste as listemal,
  type Tekststil,
  tekstfarge,
  tekststiler,
} from '../design/dokumentstil';
import { listenumre, type Nummerering, nummerer } from '../dokument/nummerering';
import type {
  Blokk,
  Dokument,
  Illustrasjon,
  Kommentar,
  Punkt,
  Sideretning,
  Tekstblokk,
} from '../dokument/skjema';
import { type Illustrasjonsplass, illustrasjonsplass } from '../geometri/plass';
import { rektbane } from './baner';
import type { Skrift } from './fonter';
import { brytLinjer, type Linje, type Tekststykke } from './linjer';
import type { Tegneelement } from './tegneelement';
import { tegnIllustrasjon, tegnMarkor } from './tegnillustrasjon';
import type { Tekstmaaler } from './tekstmaal';

/** Der innholdet på et ark begynner i dokumentet. */
export interface Arkstart {
  blokk: number;
  /** Satt når arket begynner midt i kommentarlisten til en illustrasjon. */
  kommentarId: string | null;
  /** Tegnposisjon i blokken eller kommentaren. 0 betyr at den begynner på dette arket. */
  tegn: number;
  /** Antall linjer av blokken eller kommentaren som står på arkene før. */
  linje: number;
}

export interface Ark {
  retning: Sideretning;
  bredde: number;
  hoyde: number;
  /** I punkt fra arkets øvre venstre hjørne, i leserekkefølge. */
  elementer: Tegneelement[];
  start: Arkstart;
  /** Hvor langt ned innholdet når, målt fra toppmargen. */
  brukt: number;
}

export interface Ombryting {
  ark: Ark[];
  /** Størrelsen hver illustrasjon har fått, etter id. Redigeringsflaten viser den likt. */
  plass: ReadonlyMap<string, Illustrasjonsplass>;
}

const PUNKT_PER_MM = 72 / 25.4;
const MARG = {
  topp: arkmal.marg.topp * PUNKT_PER_MM,
  side: arkmal.marg.side * PUNKT_PER_MM,
  bunn: arkmal.marg.bunn * PUNKT_PER_MM,
};

/** Arkets mål i punkt, og flaten innenfor margene. */
export function arkmaal(retning: Sideretning) {
  const [kort, lang] = [arkmal.bredde * PUNKT_PER_MM, arkmal.hoyde * PUNKT_PER_MM];
  const [bredde, hoyde] = retning === 'staende' ? [kort, lang] : [lang, kort];
  const flate = { bredde: bredde - 2 * MARG.side, hoyde: hoyde - MARG.topp - MARG.bunn };
  return { bredde, hoyde, marg: MARG, flate };
}

/** Minste antall linjer av et avsnitt som får stå alene nederst eller øverst på et ark. */
const LINJER_SAMMEN = 2;
/** De første linjene som må få plass for at et avsnitt kan begynne på et ark. */
const forsteLinjer = (antall: number) => (antall < 2 * LINJER_SAMMEN ? antall : LINJER_SAMMEN);
/**
 * Et bilde kan krympes litt for å stå sammen med overskriften over eller kommentarene under, men
 * aldri til under denne andelen av størrelsen det ellers ville hatt.
 */
const MINSTE_KRYMPING = 0.6;
export const KODESTORRELSE = 0.9;
/** Nummeret foran en kommentar i listen, i punkt. */
export const MARKORRADIUS = 6.5;

interface Stykke extends Tekststykke {
  farge: string;
  utheving: string | null;
  gjennomstreket: boolean;
}

function stykkerFor(blokk: Tekstblokk): Stykke[] {
  const stil: Tekststil = tekststiler[blokk.stil];
  return blokk.innhold.map((bit) => ({
    tekst: bit.tekst,
    farge: bit.farge ?? tekstfarge,
    utheving: bit.utheving ?? null,
    gjennomstreket: !!bit.gjennomstreket,
    skrift: bit.kode
      ? {
          familie: 'JetBrains Mono',
          vekt: bit.fet ? 700 : 400,
          kursiv: false,
          storrelse: stil.storrelse * (blokk.stil === 'kode' ? 1 : KODESTORRELSE),
          sperring: 0,
        }
      : skriftAv(stil, !!bit.fet, !!bit.kursiv),
  }));
}

const skriftAv = (stil: Tekststil, fet = false, kursiv = false): Skrift => ({
  familie: stil.familie,
  vekt: fet ? 700 : stil.vekt,
  kursiv,
  storrelse: stil.storrelse,
  sperring: stil.sperring,
});

const linjehoydeI = (stil: Tekststil) => stil.linjehoyde * stil.storrelse;

/** Tekst uten egen formatering, som kommentarer og bildetekst. */
const enkleLinjer = (tekst: string, stil: Tekststil, bredde: number, maaler: Tekstmaaler) =>
  brytLinjer<Stykke>(
    [{ tekst, skrift: skriftAv(stil), farge: tekstfarge, utheving: null, gjennomstreket: false }],
    bredde,
    maaler,
    stil.storrelse,
  );

const kommentarlinjer = ({ tekst }: Kommentar, bredde: number, maaler: Tekstmaaler) =>
  enkleLinjer(tekst, tekststiler.kommentar, bredde - listemal.innrykk, maaler);

/** Nummeret foran en kommentar i listen. `sted` er øvre venstre hjørne av den første linjen. */
const tegnListemarkor = (kommentar: Kommentar, nummer: number, sted: Punkt, maaler: Tekstmaaler) =>
  tegnMarkor(
    sted.x + MARKORRADIUS,
    sted.y + linjehoydeI(tekststiler.kommentar) / 2,
    MARKORRADIUS,
    kommentar,
    nummer,
    maaler,
  );

/** Én ferdig brutt linje med utheving og gjennomstreking. `sted` er øvre venstre hjørne. */
function tegnLinje(
  linje: Linje<Stykke>,
  stil: Tekststil,
  sted: Punkt,
  maaler: Tekstmaaler,
): Tegneelement[] {
  const grunnlinje = sted.y + maaler.grunnlinje(skriftAv(stil), linjehoydeI(stil));
  return linje.biter.flatMap(({ stykke, tekst, x, bredde }) => {
    const { skrift, farge, utheving, gjennomstreket } = stykke;
    const { storrelse } = skrift;
    const venstre = sted.x + x;
    const flate = (y: number, hoyde: number, fyll: string): Tegneelement => ({
      type: 'bane',
      steg: rektbane({ x: venstre, y, bredde, hoyde }),
      strek: null,
      fyll,
      dekkevne: 1,
    });
    return [
      ...(utheving ? [flate(grunnlinje - storrelse, storrelse * 1.28, utheving)] : []),
      { type: 'tekst', x: venstre, y: grunnlinje, tekst, skrift, farge, dekkevne: 1 },
      ...(gjennomstreket ? [flate(grunnlinje - storrelse * 0.3, storrelse * 0.06, farge)] : []),
    ];
  });
}

/**
 * «Bilde 2» og kommentarene under hverandre, uten sideinndeling, for et bilde som skal forstås
 * alene. Teksten er like stor som på arket. Punkt fra øvre venstre hjørne.
 */
export function bildeforklaring(
  { id, kommentarer }: Illustrasjon,
  numre: Nummerering,
  bredde: number,
  maaler: Tekstmaaler,
): { elementer: Tegneelement[]; hoyde: number } {
  const { bildetekst, kommentar: stil } = tekststiler;
  const elementer: Tegneelement[] = [];
  let y = bildetekst.luftFor;
  const leggTil = (linjer: Linje<Stykke>[], x: number, av: Tekststil) => {
    for (const linje of linjer) {
      elementer.push(...tegnLinje(linje, av, { x, y }, maaler));
      y += linjehoydeI(av);
    }
    y += av.luftEtter;
  };
  leggTil(enkleLinjer(`Bilde ${numre.bilder.get(id)}`, bildetekst, bredde, maaler), 0, bildetekst);
  for (const k of kommentarer) {
    const nummer = numre.kommentarer.get(k.id) ?? 0;
    elementer.push(...tegnListemarkor(k, nummer, { x: 0, y }, maaler));
    leggTil(kommentarlinjer(k, bredde, maaler), listemal.innrykk, stil);
  }
  return { elementer, hoyde: y - (kommentarer.length > 0 ? stil : bildetekst).luftEtter };
}

/**
 * Deler innholdet i ark. Samme resultat brukes til forhåndsvisning, PDF og sideskiftene i
 * redigeringsflaten. Illustrasjoner skal være behandlet av `synlighet` på forhånd.
 */
export function ombryt(
  innhold: Pick<Dokument, 'retning' | 'blokker'>,
  maaler: Tekstmaaler,
): Ombryting {
  return new Ombryter(innhold, maaler).kjor();
}

interface Avsnittsoppsett {
  bredde: number;
  maaler: Tekstmaaler;
  innrykk: number;
  linjer: Linje<Stykke>[];
}

/** Når brukeren skriver, er alle andre avsnitt de samme objektene og trenger ikke brytes på nytt. */
const husket = new WeakMap<Tekstblokk, Avsnittsoppsett>();

class Ombryter {
  readonly #blokker: readonly Blokk[];
  readonly #numre;
  readonly #listenumre;
  readonly #ark: Ark[] = [];
  readonly #plass = new Map<string, Illustrasjonsplass>();
  #retning: Sideretning;
  #side!: Ark;
  #flate = { bredde: 0, hoyde: 0 };
  /** Luften etter forrige element. Den slås sammen med luften før det neste, som i CSS. */
  #luft = 0;
  /** Om arket så langt bare har overskrifter, som skal stå sammen med det som følger. */
  #bareOverskrift = true;

  constructor(
    innhold: Pick<Dokument, 'retning' | 'blokker'>,
    private readonly maaler: Tekstmaaler,
  ) {
    this.#blokker = innhold.blokker;
    this.#numre = nummerer(innhold.blokker);
    this.#listenumre = listenumre(innhold.blokker);
    this.#retning = innhold.retning;
  }

  kjor(): Ombryting {
    this.#nyttArk({ blokk: 0, kommentarId: null, tegn: 0, linje: 0 });
    this.#blokker.forEach((blokk, i) => {
      if (blokk.type === 'sideskift') this.#sideskift(blokk.retning, i);
      else if (blokk.type === 'illustrasjon') this.#illustrasjon(blokk, i);
      else this.#tekst(blokk, i);
    });
    return { ark: this.#ark, plass: this.#plass };
  }

  get #erTomt() {
    return this.#side.brukt === 0;
  }

  #nyttArk(start: Arkstart) {
    const { bredde, hoyde, flate } = arkmaal(this.#retning);
    this.#side = { retning: this.#retning, bredde, hoyde, elementer: [], start, brukt: 0 };
    this.#flate = flate;
    this.#luft = 0;
    this.#bareOverskrift = true;
    this.#ark.push(this.#side);
  }

  /** Et sideskift øverst på et tomt ark gir ingen blank side, bare eventuelt ny retning. */
  #sideskift(retning: Sideretning, i: number) {
    const start = { blokk: i + 1, kommentarId: null, tegn: 0, linje: 0 };
    this.#retning = retning;
    if (this.#erTomt) this.#ark.pop();
    this.#nyttArk(start);
  }

  /** Toppen av det neste elementet, regnet fra toppmargen. */
  #neste(luftFor: number): number {
    return this.#erTomt ? 0 : this.#side.brukt + Math.max(this.#luft, luftFor);
  }

  #luftFor(blokk: Blokk): number {
    if (blokk.type === 'sideskift') return 0;
    return blokk.type === 'illustrasjon'
      ? arkmal.luftRundtIllustrasjon
      : tekststiler[blokk.stil].luftFor;
  }

  /** Høyden som må få plass sammen med en overskrift rett før, så den ikke blir stående alene. */
  #minstehoyde(i: number): number {
    const blokk = this.#blokker[i];
    if (!blokk || blokk.type === 'sideskift') return 0;
    if (blokk.type === 'illustrasjon') return this.#illustrasjonsoppsett(blokk).trenger;
    const stil = tekststiler[blokk.stil];
    const { linjer } = this.#oppsett(blokk);
    const hoyde = Math.min(linjer.length, LINJER_SAMMEN) * linjehoydeI(stil);
    return blokk.stil.startsWith('overskrift') ? hoyde + this.#folge(i, stil.luftEtter) : hoyde;
  }

  #folge(i: number, luftEtter: number): number {
    const neste = this.#blokker[i + 1];
    if (!neste) return 0;
    return Math.max(luftEtter, this.#luftFor(neste)) + this.#minstehoyde(i + 1);
  }

  #oppsett(blokk: Tekstblokk): Avsnittsoppsett {
    const { bredde } = this.#flate;
    let oppsett = husket.get(blokk);
    if (oppsett?.bredde !== bredde || oppsett.maaler !== this.maaler) {
      const innrykk = blokk.liste ? (blokk.liste.niva + 1) * listemal.innrykk : 0;
      const linjer = brytLinjer(
        stykkerFor(blokk),
        bredde - innrykk,
        this.maaler,
        tekststiler[blokk.stil].storrelse,
      );
      oppsett = { bredde, maaler: this.maaler, innrykk, linjer };
      husket.set(blokk, oppsett);
    }
    return oppsett;
  }

  #tekst(blokk: Tekstblokk, i: number) {
    const stil: Tekststil = tekststiler[blokk.stil];
    const { innrykk, linjer } = this.#oppsett(blokk);
    const linjehoyde = linjehoydeI(stil);
    const neste = this.#blokker[i + 1];
    const erOverskrift = blokk.stil.startsWith('overskrift');
    // En overskrift og det første av det den hører til, flyttes samlet hvis det er plass på et ark.
    const folge = erOverskrift ? this.#folge(i, stil.luftEtter) : 0;

    this.#linjer(linjer, {
      stil,
      linjehoyde,
      x: innrykk,
      luftFor: stil.luftFor,
      folge,
      sted: { blokk: i, kommentarId: null },
      forste: (y) => this.#listemerke(blokk, i, innrykk, y, linjehoyde),
    });
    if (!erOverskrift) this.#bareOverskrift = false;
    const iListe = blokk.liste && neste?.type === 'tekst' && neste.liste;
    this.#luft = iListe ? listemal.luftMellom : stil.luftEtter;
  }

  /** Legger linjer nedover og bytter ark når det trengs, uten å etterlate enslige linjer. */
  #linjer(
    linjer: Linje<Stykke>[],
    valg: {
      stil: Tekststil;
      linjehoyde: number;
      x: number;
      luftFor: number;
      folge: number;
      sted: Pick<Arkstart, 'blokk' | 'kommentarId'>;
      forste: (y: number) => void;
      vedNyttArk?: () => void;
    },
  ) {
    const { linjehoyde } = valg;
    let i = 0;
    while (i < linjer.length) {
      const topp = this.#neste(i === 0 ? valg.luftFor : 0);
      const ledig = this.#flate.hoyde - topp + 0.01;
      const igjen = linjer.length - i;
      let antall = Math.min(igjen, Math.floor(ledig / linjehoyde));
      if (antall < igjen) {
        const rest = igjen - antall;
        if (rest < LINJER_SAMMEN) antall -= LINJER_SAMMEN - rest;
        if (antall < LINJER_SAMMEN) antall = 0;
      } else if (igjen * linjehoyde + valg.folge > ledig) {
        antall = 0;
      }
      if (antall <= 0) {
        if (!this.#erTomt) {
          this.#nyttArk({ ...valg.sted, tegn: linjer[i]?.start ?? 0, linje: i });
          valg.vedNyttArk?.();
          continue;
        }
        antall = Math.max(1, Math.min(igjen, Math.floor(ledig / linjehoyde)));
      }
      if (i === 0) valg.forste(topp);
      for (const linje of linjer.slice(i, i + antall)) {
        this.#linje(linje, valg.stil, valg.x, this.#neste(i === 0 ? valg.luftFor : 0), linjehoyde);
        this.#luft = 0;
        i++;
      }
    }
  }

  #linje(linje: Linje<Stykke>, stil: Tekststil, x: number, y: number, linjehoyde: number) {
    const sted = { x: MARG.side + x, y: MARG.topp + y };
    this.#side.elementer.push(...tegnLinje(linje, stil, sted, this.maaler));
    this.#side.brukt = y + linjehoyde;
  }

  #listemerke(blokk: Tekstblokk, i: number, innrykk: number, y: number, linjehoyde: number) {
    if (!blokk.liste) return;
    const skrift = skriftAv(tekststiler.brodtekst);
    const nummer = this.#listenumre.get(i);
    const tekst = nummer === undefined ? '•' : `${nummer}.`;
    const bredde = this.maaler.bredde(tekst, skrift);
    this.#side.elementer.push({
      type: 'tekst',
      x: MARG.side + innrykk - 5 - bredde,
      y: MARG.topp + y + this.maaler.grunnlinje(skrift, linjehoyde),
      // Mellomrommet skiller merket fra teksten når innholdet kopieres ut av PDF-en.
      tekst: `${tekst} `,
      skrift,
      farge: tekstfarge,
      dekkevne: 1,
    });
  }

  /** Bildestørrelse og kommentarlinjer, og høyden som helst skal stå samlet på ett ark. */
  #illustrasjonsoppsett(ill: Illustrasjon) {
    const { bredde, hoyde: arkhoyde } = this.#flate;
    const kommentarer = ill.kommentarer.map((kommentar) => ({
      kommentar,
      linjer: kommentarlinjer(kommentar, bredde, this.maaler),
    }));
    const { luftEtter } = tekststiler.kommentar;
    const linjehoyde = linjehoydeI(tekststiler.kommentar);
    const listehoyde =
      kommentarer.length === 0
        ? 0
        : kommentarer.reduce(
            (sum, k) => sum + k.linjer.length * linjehoyde + luftEtter,
            this.#bildetekst(ill, '').hoyde,
          );
    const hel = illustrasjonsplass(ill, this.#flate);
    const medListe = Math.min(hel.hoyde, arkhoyde - listehoyde);
    const samlet = medListe >= hel.hoyde * MINSTE_KRYMPING;
    const plass = samlet ? illustrasjonsplass(ill, { bredde, hoyde: medListe }, this.#flate) : hel;
    return {
      plass,
      kommentarer,
      linjehoyde,
      listehoyde: samlet ? listehoyde : 0,
      trenger: plass.hoyde + (samlet ? listehoyde : 0),
    };
  }

  #illustrasjon(ill: Illustrasjon, i: number) {
    const oppsett = this.#illustrasjonsoppsett(ill);
    const { kommentarer, linjehoyde } = oppsett;
    let { plass } = oppsett;
    let topp = this.#neste(arkmal.luftRundtIllustrasjon);
    if (!this.#erTomt && topp + oppsett.trenger > this.#flate.hoyde + 0.01) {
      const ledig = this.#flate.hoyde - topp - oppsett.listehoyde;
      if (this.#bareOverskrift && ledig >= plass.hoyde * MINSTE_KRYMPING) {
        plass = illustrasjonsplass(ill, { bredde: this.#flate.bredde, hoyde: ledig }, this.#flate);
      } else {
        this.#nyttArk({ blokk: i, kommentarId: null, tegn: 0, linje: 0 });
        topp = 0;
      }
    }
    this.#bareOverskrift = false;
    this.#plass.set(ill.id, plass);
    this.#side.elementer.push({
      type: 'gruppe',
      avbildning: {
        skala: plass.tilArk.skala,
        dx: plass.tilArk.dx + MARG.side,
        dy: plass.tilArk.dy + MARG.topp + topp,
      },
      klipp: null,
      elementer: tegnIllustrasjon(ill, this.#numre.kommentarer, plass.markorradius, this.maaler),
    });
    this.#side.brukt = topp + plass.hoyde;
    this.#luft = 0;

    const [forste] = kommentarer;
    if (forste) {
      const bildetekst = this.#bildetekst(ill, '');
      const minst = bildetekst.hoyde + forsteLinjer(forste.linjer.length) * linjehoyde;
      // Bildeteksten hører til listen og skal aldri stå alene nederst på arket.
      if (this.#side.brukt + minst > this.#flate.hoyde + 0.01) {
        this.#nyttArk({ blokk: i, kommentarId: forste.kommentar.id, tegn: 0, linje: 0 });
      }
      bildetekst.tegn();
    }
    for (const { kommentar, linjer } of kommentarer) {
      this.#linjer(linjer, {
        stil: tekststiler.kommentar,
        linjehoyde,
        x: listemal.innrykk,
        luftFor: 0,
        folge: 0,
        sted: { blokk: i, kommentarId: kommentar.id },
        vedNyttArk: () => this.#bildetekst(ill, ', fortsetter').tegn(),
        forste: (y) =>
          this.#side.elementer.push(
            ...tegnListemarkor(
              kommentar,
              this.#numre.kommentarer.get(kommentar.id) ?? 0,
              { x: MARG.side, y: MARG.topp + y },
              this.maaler,
            ),
          ),
      });
      this.#luft = tekststiler.kommentar.luftEtter;
    }
    this.#luft = arkmal.luftRundtIllustrasjon;
  }

  /** «Bilde 2» over kommentarlisten, så den kan kobles til bildet også på neste ark. */
  #bildetekst(ill: Illustrasjon, tillegg: string) {
    const stil = tekststiler.bildetekst;
    const linjehoyde = linjehoydeI(stil);
    const tekst = `Bilde ${this.#numre.bilder.get(ill.id)}${tillegg}`;
    return {
      hoyde: stil.luftFor + linjehoyde + stil.luftEtter,
      tegn: () => {
        const [linje] = enkleLinjer(tekst, stil, this.#flate.bredde, this.maaler);
        if (linje) this.#linje(linje, stil, 0, this.#neste(stil.luftFor), linjehoyde);
        this.#luft = stil.luftEtter;
      },
    };
  }
}
