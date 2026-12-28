import { baseKeymap, chainCommands } from 'prosemirror-commands';
import { closeHistory, history } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { type Command, EditorState, type Plugin, Selection } from 'prosemirror-state';
import { EditorView, type NodeViewConstructor } from 'prosemirror-view';
import { nyId, nyIllustrasjon } from '../dokument/lag';
import type { Illustrasjon, Storrelse } from '../dokument/skjema';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import { type Avledet, avledet, avledetAv } from './avledet';
import { type Angretrinn, angretrinn, illustrasjonsendring } from './historikk';
import {
  fortsettUnder,
  fyllPlass,
  holdPlass,
  plassholdere,
  skrivUnder,
  slippPlass,
} from './innsetting';
import { type Innhold, tilNode } from './omforming';
import { skjema } from './skjema';

export interface Bildetilgang {
  /** Kontrollerer og tar vare på bildet. Avviser med en forklaring brukeren kan lese. */
  leggTilBilde: (blob: Blob) => Promise<{ id: string; storrelse: Storrelse }>;
  /** Adressen (blob:) bildet kan vises fra. */
  bildeadresse: (bildeId: string) => string;
}

export interface Redaktorvalg extends Bildetilgang {
  maaler: Tekstmaaler;
  /** Tegner illustrasjoner. Uten denne vises en tom ramme. */
  illustrasjonsvisning?: NodeViewConstructor;
  /** Snarveier fra kommandoregisteret. */
  snarveier?: Record<string, Command>;
  /** Tillegg fra andre deler, for eksempel regler for skriving. */
  utvidelser?: Plugin[];
  vedBildefeil?: (feil: unknown, fil: Blob) => void;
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

  constructor(
    private readonly valg: Redaktorvalg,
    innhold: Innhold,
  ) {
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
        dispatchTransaction: (tr) => this.#sett(this.#tilstand.apply(tr)),
        handlePaste: (_, hendelse) => this.#limInn(hendelse),
      },
    );
    this.#visning = visning;
    return () => {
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

  /** Setter inn bilder i rekkefølge ved markøren, eller ved `pos`, selv om klargjøringen tar tid. */
  async settInnBilder(filer: readonly Blob[], pos = this.#tilstand.selection.to): Promise<void> {
    const dokumentnummer = this.#dokumentnummer;
    const plass = nyId();
    this.#sett(this.#tilstand.apply(holdPlass(this.#tilstand, plass, pos)));
    for (const fil of filer) {
      try {
        const { id, storrelse } = await this.valg.leggTilBilde(fil);
        if (this.#dokumentnummer !== dokumentnummer) return;
        const node = skjema.node('illustrasjon', { data: nyIllustrasjon(id, storrelse) });
        this.#sett(this.#tilstand.apply(fyllPlass(this.#tilstand, plass, node)));
        this.avsluttTrinn();
      } catch (feil) {
        this.valg.vedBildefeil?.(feil, fil);
      }
    }
    if (this.#dokumentnummer === dokumentnummer) {
      this.#sett(this.#tilstand.apply(slippPlass(this.#tilstand, plass)));
    }
  }

  #limInn({ clipboardData }: ClipboardEvent): boolean {
    if (!clipboardData) return false;
    const bilder = [...clipboardData.files].filter((f) => f.type.startsWith('image/'));
    // Regneark og tekstbehandlere legger også ved et bilde av teksten. Da er det teksten som gjelder.
    if (bilder.length === 0 || clipboardData.getData('text/plain').trim() !== '') return false;
    void this.settInnBilder(bilder);
    return true;
  }
}
