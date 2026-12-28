import { baseKeymap, chainCommands, deleteSelection } from 'prosemirror-commands';
import { closeHistory, history } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import type { Slice } from 'prosemirror-model';
import {
  type Command,
  EditorState,
  NodeSelection,
  type Plugin,
  Selection,
} from 'prosemirror-state';
import { EditorView, type NodeViewConstructor } from 'prosemirror-view';
import { nyId, nyIllustrasjon } from '../dokument/lag';
import type { Illustrasjon, Storrelse } from '../dokument/skjema';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { type Avledet, avledet, avledetAv } from './avledet';
import { taImotFiler } from './filmottak';
import { flyttIllustrasjon, unikeIder } from './flytting';
import { type Angretrinn, angretrinn, finnIllustrasjon, illustrasjonsendring } from './historikk';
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
import { klikkUnder } from './klikkunder';
import { type Innhold, tilNode } from './omforming';
import { erIllustrasjon, skjema } from './skjema';
import { illustrasjonerI, medBilder, Utklipp, utenFilnavn } from './utklipp';

export interface Bildetilgang {
  /** Kontrollerer og tar vare på bildet. Avviser med en forklaring brukeren kan lese. */
  leggTilBilde: (blob: Blob) => Promise<{ id: string; storrelse: Storrelse }>;
  /** Adressen (blob:) bildet kan vises fra. */
  bildeadresse: (bildeId: string) => string;
  hentOriginal: (bildeId: string) => Promise<Blob>;
}

/** Noe som ikke ble satt inn, med en forklaring brukeren kan lese. */
export interface Avvist {
  /** Null når det ikke kom fra en fil. */
  filnavn: string | null;
  grunn: string;
}

export interface Redaktorvalg extends Bildetilgang {
  maaler: Tekstmaaler;
  /** Tegner illustrasjoner. Uten denne vises en tom ramme. */
  illustrasjonsvisning?: NodeViewConstructor;
  /** Snarveier fra kommandoregisteret. */
  snarveier?: Record<string, Command>;
  /** Tillegg fra andre deler, for eksempel regler for skriving. */
  utvidelser?: Plugin[];
  /** Kalles etter hver innsetting. Listen er tom når alt gikk bra. */
  vedInnsetting?: (avviste: readonly Avvist[]) => void;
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
    this.#utklipp = new Utklipp(valg.hentOriginal);
    this.#utvidelser = [
      ...(valg.utvidelser ?? []),
      keymap(valg.snarveier ?? {}),
      keymap({ Enter: fortsettUnder }),
      keymap({
        ...baseKeymap,
        'Shift-Enter': chainCommands(fortsettUnder, (state, dispatch) => {
          dispatch?.(state.tr.replaceSelectionWith(skjema.node('linjeskift')).scrollIntoView());
          return true;
        }),
      }),
      history(),
      angretrinn,
      plassholdere,
      skrivUnder,
      klikkUnder,
      unikeIder,
      bildeinnsetting((filer) => this.settInnBilder(filer)),
      avledet(valg.maaler),
    ];
    this.#tilstand = this.#nyTilstand(innhold);
  }

  #nyTilstand(innhold: Innhold): EditorState {
    const doc = tilNode(innhold);
    return EditorState.create({ doc, plugins: this.#utvidelser, selection: Selection.atEnd(doc) });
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
        dispatchTransaction: (tr) => this.#sett(this.#tilstand.apply(tr)),
        clipboardSerializer: this.#utklipp.serializer,
        clipboardParser: this.#utklipp.parser,
        handleDOMEvents: { copy: this.#kopierer, cut: this.#kopierer },
        handlePaste: (_, hendelse, utsnitt) => this.#limInn(hendelse, utsnitt),
        handleScrollToSelection: rullTilIllustrasjon,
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

  /** Åpner et annet dokument, med tom angrehistorikk. */
  vis(innhold: Innhold) {
    this.#dokumentnummer++;
    this.#sett(this.#nyTilstand(innhold));
  }

  /** Kalles etter hver endring, også av utvalg. Pilfunksjon, så den passer til useSyncExternalStore. */
  readonly lytt = (lytter: () => void): (() => void) => {
    this.#lyttere.add(lytter);
    return () => this.#lyttere.delete(lytter);
  };

  utfor(kommando: Command): boolean {
    return kommando(
      this.#tilstand,
      (tr) => this.#sett(this.#tilstand.apply(tr)),
      this.#visning ?? undefined,
    );
  }

  kan(kommando: Command): boolean {
    return kommando(this.#tilstand, undefined, this.#visning ?? undefined);
  }

  /** Hindrer at det neste brukeren gjør, slås sammen med det som nettopp ble gjort. */
  avsluttTrinn() {
    this.#sett(this.#tilstand.apply(closeHistory(this.#tilstand.tr)));
  }

  /** Eneste måte å endre bilde, markeringer og kommentarer på. */
  endreIllustrasjon(
    id: string,
    endre: (illustrasjon: Illustrasjon) => Illustrasjon,
    trinn: Angretrinn = 'nytt',
  ) {
    const tr = illustrasjonsendring(this.#tilstand, id, endre, trinn);
    if (!tr) return;
    this.#sett(this.#tilstand.apply(tr));
    if (trinn === 'nytt') this.avsluttTrinn();
  }

  velgIllustrasjon(id: string) {
    const funnet = finnIllustrasjon(this.#tilstand, id);
    if (!funnet) return;
    const { tr } = this.#tilstand;
    this.#sett(this.#tilstand.apply(tr.setSelection(NodeSelection.create(tr.doc, funnet.pos))));
    this.#visning?.focus();
  }

  /** Flytter hele illustrasjonen til en posisjon mellom to blokker, som ett angretrinn. */
  flyttIllustrasjon(id: string, til: number) {
    const tr = flyttIllustrasjon(this.#tilstand, id, til);
    if (!tr) return;
    this.#sett(this.#tilstand.apply(tr));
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
          this.#sett(this.#tilstand.apply(fyllPlass(this.#tilstand, plass, node)));
          this.avsluttTrinn();
        } catch (feil) {
          avviste.push({
            filnavn: utenFilnavn(fil) ? null : (fil as File).name,
            grunn: forklar(feil),
          });
        }
      }
      this.valg.vedInnsetting?.(avviste);
    });
  }

  /** Holder av plassen til arbeidet er ferdig. `gjelder` er usann når dokumentet er byttet ut. */
  async #medPlass(pos: number, arbeid: (plass: string, gjelder: () => boolean) => Promise<void>) {
    const dokumentnummer = this.#dokumentnummer;
    const gjelder = () => this.#dokumentnummer === dokumentnummer;
    const plass = nyId();
    this.#sett(this.#tilstand.apply(holdPlass(this.#tilstand, plass, pos)));
    try {
      await arbeid(plass, gjelder);
    } finally {
      if (gjelder()) this.#sett(this.#tilstand.apply(slippPlass(this.#tilstand, plass)));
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
      this.valg.vedInnsetting?.([{ filnavn: null, grunn: ANNEN_FANE }]);
      if (utsnitt.size === 0) return true;
    }
    if (illustrasjonerI(utsnitt).length === 0) return false;
    void this.#settInnKopi(utsnitt);
    return true;
  }

  async #settInnKopi(utsnitt: Slice): Promise<void> {
    if (!(this.#tilstand.selection instanceof NodeSelection)) this.utfor(deleteSelection);
    const settInn = (plass: string, innhold: Slice) => {
      const { content, openStart } = innhold;
      const bareBildet = content.childCount === 1 && openStart === 0 && content.firstChild;
      const fyll = bareBildet
        ? fyllPlass(this.#tilstand, plass, bareBildet)
        : fyllPlassMedUtsnitt(this.#tilstand, plass, innhold);
      this.#sett(this.#tilstand.apply(fyll));
      this.avsluttTrinn();
    };
    const pos = this.#tilstand.selection.to;
    // I samme dokument finnes bildene allerede, og kopien settes inn uten å vente.
    const sammeDokument = this.#kopiertFra === this.#dokumentnummer;
    await this.#medPlass(pos, async (plass, gjelder) => {
      if (sammeDokument) return settInn(plass, utsnitt);
      try {
        const nye = new Map<string, string>();
        for (const [id, original] of await this.#utklipp.originaler(utsnitt)) {
          nye.set(id, (await this.valg.leggTilBilde(original)).id);
        }
        if (gjelder()) settInn(plass, medBilder(utsnitt, nye));
      } catch (feil) {
        this.valg.vedInnsetting?.([{ filnavn: null, grunn: forklar(feil) }]);
      }
    });
  }
}

const ANNEN_FANE = 'Bildet må limes inn i samme fane som det ble kopiert fra.';

const forklar = (feil: unknown): string =>
  feil instanceof Error && feil.message ? feil.message : 'Bildet kunne ikke leses.';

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
