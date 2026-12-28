import { baseKeymap, chainCommands, deleteSelection } from 'prosemirror-commands';
import { closeHistory, history } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import type { Node, Slice } from 'prosemirror-model';
import {
  type Command,
  EditorState,
  NodeSelection,
  Plugin,
  Selection,
  type Transaction,
} from 'prosemirror-state';
import { EditorView, type NodeViewConstructor } from 'prosemirror-view';
import { nyId, nyIllustrasjon } from '../dokument/lag';
import type { Illustrasjon, Storrelse } from '../dokument/skjema';
import { sladderPerBilde } from '../geometri/synlighet';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { angrevern } from './angrevern';
import { type Avledet, avledet, avledetAv } from './avledet';
import { taImotFiler } from './filmottak';
import { flyttIllustrasjon, unikeIder } from './flytting';
import {
  type Angretrinn,
  angretrinn,
  endrerBilderekken,
  finnIllustrasjon,
  illustrasjonsendring,
} from './historikk';
import {
  bildeinnsetting,
  fortsettUnder,
  fyllPlass,
  fyllPlassMedUtsnitt,
  holdPlass,
  plassholdere,
  skrivUnder,
  slippPlass,
} from './innsetting';
import { AnnenFane, type Avvist, Innsettingsfeil } from './innsettingsfeil';
import { klikkUnder } from './klikkunder';
import { type Innhold, tilNode } from './omforming';
import { erIllustrasjon, skjema } from './skjema';
import { sladdevern } from './sladdevern';
import { tekstregler } from './tekstregler';
import { illustrasjonerI, Utklipp, utenFilnavn } from './utklipp';

export interface Bildetilgang {
  /** Kontrollerer og tar vare på bildet. Samme fil gir alltid samme id. */
  leggTilBilde: (blob: Blob) => Promise<{ id: string; storrelse: Storrelse }>;
  /** Adressen (blob:) bildet kan vises fra. */
  bildeadresse: (bildeId: string) => string;
  hentOriginal: (bildeId: string) => Promise<Blob>;
}

export interface Redaktorvalg extends Bildetilgang {
  maaler: Tekstmaaler;
  /** Tegner illustrasjoner. Uten denne vises en tom ramme. */
  illustrasjonsvisning?: NodeViewConstructor;
  /** Snarveier fra kommandoregisteret. */
  snarveier?: Record<string, Command>;
  /** Tillegg fra andre deler, for eksempel regler for skriving. */
  utvidelser?: Plugin[];
  /** Kalles én gang for hver innsetting der noe ikke kom med. */
  vedBildefeil?: (feil: Innsettingsfeil) => void;
}

/**
 * Den eneste veien inn til dokumentet mens det redigeres. Tekst og grafikk deler samme tilstand og
 * angrehistorikk. Kan brukes uten visning, for eksempel i tester.
 */
export class Redaktor {
  #tilstand: EditorState;
  #visning: EditorView | null = null;
  #dokumentnummer = 0;
  readonly #lyttere = new Set<() => void>();
  readonly #utvidelser: Plugin[];
  readonly #utklipp: Utklipp;
  /** Dokumentet det sist ble kopiert fra. */
  #kopiertFra = -1;

  constructor(
    private readonly valg: Redaktorvalg,
    innhold: Innhold,
  ) {
    this.#utklipp = new Utklipp({
      hentOriginal: valg.hentOriginal,
      sladder: (id) => sladderPerBilde(this.avledet.innhold.blokker).get(id) ?? [],
    });
    this.#utvidelser = [
      ...(valg.utvidelser ?? []),
      // Etter tilleggene, som kan ha noe eget valgt som kopieringen gjelder.
      new Plugin({ props: { handleDOMEvents: { copy: this.#kopierer, cut: this.#kopierer } } }),
      ...tekstregler,
      keymap(valg.snarveier ?? {}),
      keymap({ Enter: fortsettUnder }),
      keymap({
        ...baseKeymap,
        'Shift-Enter': chainCommands(fortsettUnder, (state, dispatch) => {
          dispatch?.(state.tr.replaceSelectionWith(skjema.node('linjeskift')).scrollIntoView());
          return true;
        }),
      }),
      angrevern,
      history(),
      angretrinn,
      plassholdere,
      skrivUnder,
      klikkUnder,
      unikeIder,
      sladdevern,
      bildeinnsetting((filer) => this.settInnBilder(filer)),
      avledet(valg.maaler),
    ];
    this.#tilstand = this.#nyTilstand(innhold);
  }

  #nyTilstand(innhold: Innhold, markor = Number.POSITIVE_INFINITY): EditorState {
    const doc = tilNode(innhold);
    const selection =
      markor < doc.content.size
        ? Selection.near(doc.resolve(Math.max(0, markor)))
        : Selection.atEnd(doc);
    return EditorState.create({ doc, plugins: this.#utvidelser, selection });
  }

  /** Kobler redigeringen til siden. Returnerer en funksjon som kobler den fra igjen. */
  koble(sted: HTMLElement): () => void {
    const visning = new EditorView(
      { mount: sted },
      {
        state: this.#tilstand,
        attributes: { class: 'dokument', 'aria-label': 'Dokument', spellcheck: 'true' },
        nodeViews: this.valg.illustrasjonsvisning
          ? { illustrasjon: this.valg.illustrasjonsvisning }
          : {},
        // Markøren skal ikke ligge helt inntil verktøylinjen eller tastaturet når det rulles.
        scrollThreshold: 24,
        scrollMargin: 48,
        dispatchTransaction: (tr) => this.#bruk(tr),
        clipboardSerializer: this.#utklipp.serializer,
        clipboardParser: this.#utklipp.parser,
        handlePaste: (_, hendelse, utsnitt) => this.#limInn(hendelse, utsnitt),
        handleScrollToSelection: rullTilIllustrasjon,
        handleDOMEvents: { focus: beholdBildevalget },
      },
    );
    this.#visning = visning;
    const slutt = taImotFiler(visning, (filer, pos) => {
      visning.focus();
      void this.settInnBilder(filer, pos);
    });
    return () => {
      slutt();
      visning.destroy();
      if (this.#visning === visning) this.#visning = null;
    };
  }

  get visning(): EditorView | null {
    return this.#visning;
  }

  get tilstand(): EditorState {
    return this.#tilstand;
  }

  /** Innhold, sideinndeling og numre for dokumentet slik det er akkurat nå. */
  get avledet(): Avledet {
    return avledetAv(this.#tilstand);
  }

  #sett(tilstand: EditorState) {
    this.#tilstand = tilstand;
    this.#visning?.updateState(tilstand);
    for (const lytter of this.#lyttere) lytter();
  }

  /** Bilder som settes inn, flyttes eller fjernes, blir aldri del av et annet angretrinn. */
  #bruk(tr: Transaction) {
    const egetTrinn = endrerBilderekken(tr);
    this.#sett(this.#tilstand.apply(egetTrinn ? closeHistory(tr) : tr));
    if (egetTrinn) this.avsluttTrinn();
  }

  /** Åpner et annet dokument, med tom angrehistorikk. Uten `markor` står markøren til slutt. */
  vis(innhold: Innhold, markor?: number) {
    this.#dokumentnummer++;
    this.#sett(this.#nyTilstand(innhold, markor));
  }

  /** Kalles etter hver endring, også av utvalg. Pilfunksjon, så den passer til useSyncExternalStore. */
  readonly lytt = (lytter: () => void): (() => void) => {
    this.#lyttere.add(lytter);
    return () => this.#lyttere.delete(lytter);
  };

  utfor(kommando: Command): boolean {
    return kommando(this.#tilstand, (tr) => this.#bruk(tr), this.#visning ?? undefined);
  }

  kan(kommando: Command): boolean {
    return kommando(this.#tilstand, undefined, this.#visning ?? undefined);
  }

  /** Bildet eller sideskiftet som er valgt i sin helhet, eller null når markøren står i tekst. */
  get valgtBlokk(): Node | null {
    const { selection } = this.#tilstand;
    return selection instanceof NodeSelection ? selection.node : null;
  }

  /** Setter markøren i teksten nærmest posisjonen. */
  settMarkor(pos: number) {
    const { doc, tr } = this.#tilstand;
    this.#bruk(tr.setSelection(Selection.near(doc.resolve(pos))));
  }

  /** Velger blokken som begynner ved posisjonen, for eksempel et bilde eller sideskift. */
  velg(pos: number) {
    const { doc, tr } = this.#tilstand;
    this.#bruk(tr.setSelection(NodeSelection.create(doc, pos)));
  }

  /** Ruller markøren frem hvis brukeren skriver i dokumentet. */
  visMarkor() {
    if (this.#visning?.hasFocus()) this.#bruk(this.#tilstand.tr.scrollIntoView());
  }

  /** Hindrer at det neste brukeren gjør, slås sammen med det som nettopp ble gjort. */
  avsluttTrinn() {
    this.#bruk(closeHistory(this.#tilstand.tr));
  }

  /** Eneste måte å endre bilde, markeringer og kommentarer på. */
  endreIllustrasjon(
    id: string,
    endre: (illustrasjon: Illustrasjon) => Illustrasjon,
    trinn: Angretrinn = 'nytt',
  ) {
    const tr = illustrasjonsendring(this.#tilstand, id, endre, trinn);
    if (!tr) return;
    this.#bruk(tr);
    if (trinn === 'nytt') this.avsluttTrinn();
  }

  velgIllustrasjon(id: string) {
    const funnet = finnIllustrasjon(this.#tilstand, id);
    if (!funnet) return;
    const { tr } = this.#tilstand;
    this.#bruk(tr.setSelection(NodeSelection.create(tr.doc, funnet.pos)));
    this.#visning?.focus();
  }

  /** Flytter hele illustrasjonen til en posisjon mellom to blokker, som ett angretrinn. */
  flyttIllustrasjon(id: string, til: number) {
    const tr = flyttIllustrasjon(this.#tilstand, id, til);
    if (!tr) return;
    this.#bruk(tr);
    this.avsluttTrinn();
    this.#visning?.focus();
  }

  /** Setter inn bilder i rekkefølge ved markøren, eller ved `pos`, selv om klargjøringen tar tid. */
  async settInnBilder(filer: readonly Blob[], pos?: number): Promise<void> {
    await this.#medPlass(pos ?? this.#tilstand.selection.to, async (plass, gjelder) => {
      const avviste: Avvist[] = [];
      for (const fil of filer) {
        try {
          const { id, storrelse } = await this.valg.leggTilBilde(fil);
          if (!gjelder()) return;
          const node = skjema.node('illustrasjon', { data: nyIllustrasjon(id, storrelse) });
          this.#bruk(fyllPlass(this.#tilstand, plass, node));
          this.avsluttTrinn();
        } catch (feil) {
          avviste.push({ filnavn: utenFilnavn(fil) ? null : (fil as File).name, grunn: feil });
        }
      }
      if (avviste.length > 0) this.valg.vedBildefeil?.(new Innsettingsfeil(avviste, filer.length));
    });
  }

  /** Holder av plassen til arbeidet er ferdig. `gjelder` er usann når dokumentet er byttet ut. */
  async #medPlass(pos: number, arbeid: (plass: string, gjelder: () => boolean) => Promise<void>) {
    const dokumentnummer = this.#dokumentnummer;
    const gjelder = () => this.#dokumentnummer === dokumentnummer;
    const plass = nyId();
    this.#bruk(holdPlass(this.#tilstand, plass, pos));
    try {
      await arbeid(plass, gjelder);
    } finally {
      if (gjelder()) this.#bruk(slippPlass(this.#tilstand, plass));
    }
  }

  readonly #kopierer = (): boolean => {
    if (this.#tilstand.selection.empty) return false;
    this.#utklipp.begynn();
    this.#kopiertFra = this.#dokumentnummer;
    return false;
  };

  /** Limer inn illustrasjoner som er kopiert her. Alt annet gjør ProseMirror. */
  #limInn({ clipboardData }: ClipboardEvent, utsnitt: Slice): boolean {
    if (this.#utklipp.manglerNoe(clipboardData?.getData('text/html') ?? '')) {
      this.valg.vedBildefeil?.(new Innsettingsfeil([{ filnavn: null, grunn: new AnnenFane() }]));
      if (utsnitt.size === 0) return true;
    }
    if (illustrasjonerI(utsnitt).length === 0) return false;
    void this.#settInnKopi(utsnitt);
    return true;
  }

  async #settInnKopi(kopi: Slice): Promise<void> {
    this.avsluttTrinn();
    if (!(this.#tilstand.selection instanceof NodeSelection)) this.utfor(deleteSelection);
    const { originaler, medSladder } = this.#utklipp.hent(kopi);
    const settInn = (plass: string) => {
      const sladder = sladderPerBilde(this.avledet.innhold.blokker);
      const utsnitt = medSladder((bildeId) => sladder.get(bildeId) ?? []);
      const { content, openStart } = utsnitt;
      const bareBildet = content.childCount === 1 && openStart === 0 && content.firstChild;
      const tr = bareBildet
        ? fyllPlass(this.#tilstand, plass, bareBildet)
        : fyllPlassMedUtsnitt(this.#tilstand, plass, utsnitt);
      this.#bruk(tr);
      this.avsluttTrinn();
    };
    // I samme dokument finnes bildene allerede, og kopien settes inn uten å vente.
    const sammeDokument = this.#kopiertFra === this.#dokumentnummer;
    await this.#medPlass(this.#tilstand.selection.to, async (plass, gjelder) => {
      if (sammeDokument) return settInn(plass);
      try {
        const filer = await originaler();
        await Promise.all(filer.map((fil) => this.valg.leggTilBilde(fil)));
        if (gjelder()) settInn(plass);
      } catch (feil) {
        this.valg.vedBildefeil?.(new Innsettingsfeil([{ filnavn: null, grunn: feil }]));
      }
    });
  }
}

/**
 * Når fokus kommer tilbake fra en meny, setter nettleseren en skrivemarkør, og ProseMirror ville
 * tatt den for et nytt valg. `focus` merker bildet på siden igjen før den leser utvalget.
 */
function beholdBildevalget(visning: EditorView): boolean {
  if (visning.state.selection instanceof NodeSelection) visning.focus();
  return false;
}

/** Bildet tegnes rett etter at ProseMirror er ferdig, så høyden er først kjent da. */
function rullTilIllustrasjon(visning: EditorView): boolean {
  const valgt = ({ selection }: EditorState) =>
    selection instanceof NodeSelection && erIllustrasjon(selection.node) ? selection.from : null;
  if (valgt(visning.state) === null) return false;
  requestAnimationFrame(() => {
    const pos = visning.isDestroyed ? null : valgt(visning.state);
    const figur = pos === null ? null : visning.nodeDOM(pos);
    if (figur instanceof HTMLElement) figur.scrollIntoView({ block: 'nearest' });
  });
  return true;
}
