import { DOMParser, DOMSerializer, Fragment, type Node, Slice } from 'prosemirror-model';
import { medNyeIder, nyId } from '../dokument/lag';
import type { Illustrasjon } from '../dokument/skjema';
import { type Sladd, sladderPerBilde } from '../geometri/synlighet';
import { erIllustrasjon, illustrasjonI, skjema } from './skjema';
import { Listeserialisator } from './tekstutklipp';

interface Kopi {
  data: Illustrasjon;
  /** Hentes når det kopieres, fordi dokumentet kan være lukket når det limes inn. */
  original: Promise<Blob>;
  /** Alle sladdene som gjaldt bildet i dokumentet det ble kopiert fra. */
  sladder: readonly Sladd[];
}

interface Kilde {
  hentOriginal: (bildeId: string) => Promise<Blob>;
  sladder: (bildeId: string) => readonly Sladd[];
}

/**
 * Illustrasjonene som sist ble kopiert eller klippet ut. Utklippstavlen får bare en tilfeldig
 * referanse, så den aldri røper det som er beskåret eller sladdet, og så fremmed HTML ikke kan
 * lage illustrasjoner.
 */
export class Utklipp {
  readonly #kopier = new Map<string, Kopi>();
  readonly serializer: DOMSerializer;
  readonly parser: DOMParser;

  constructor(private readonly kilde: Kilde) {
    this.serializer = new Listeserialisator(
      {
        ...DOMSerializer.nodesFromSchema(skjema),
        illustrasjon: (node) => ['figure', { 'data-illustrasjon': this.#taVarePaa(node) }],
      },
      DOMSerializer.marksFromSchema(skjema),
    );
    this.parser = new DOMParser(skjema, [
      {
        tag: 'figure[data-illustrasjon]',
        node: 'illustrasjon',
        getAttrs: (figur) => {
          const kopi = this.#kopier.get(figur.dataset.illustrasjon ?? '');
          return kopi ? { data: kopi.data } : false;
        },
      },
      ...DOMParser.fromSchema(skjema).rules,
    ]);
  }

  /** Kalles når noe nytt legges på utklippstavlen. */
  begynn() {
    this.#kopier.clear();
  }

  #taVarePaa(node: Node): string {
    const data = illustrasjonI(node);
    const referanse = nyId();
    const original = this.kilde.hentOriginal(data.bildeId);
    // En feil meldes når bildet limes inn.
    original.catch(() => {});
    this.#kopier.set(referanse, { data, original, sladder: this.kilde.sladder(data.bildeId) });
    return referanse;
  }

  /** Om HTML-en viser til illustrasjoner som ikke finnes her, for eksempel fra en annen fane. */
  manglerNoe(html: string): boolean {
    return [...html.matchAll(/data-illustrasjon="([^"]*)"/g)].some(
      ([, referanse]) => !this.#kopier.has(referanse ?? ''),
    );
  }

  /**
   * Utsnittet slik det kan settes inn i et annet dokument, med originalfilene. En sladd gjelder
   * alle visninger av bildet, så de som sto på andre illustrasjoner, må følge med.
   */
  async forAnnetDokument(utsnitt: Slice): Promise<{ utsnitt: Slice; originaler: Blob[] }> {
    const kopier = new Map([...this.#kopier.values()].map((k) => [k.data.bildeId, k]));
    const medfulgte = sladderPerBilde(illustrasjonerI(utsnitt));
    const originaler: Promise<Blob>[] = [];
    const noder = utsnitt.content.content.map((node) => {
      if (!erIllustrasjon(node)) return node;
      const data = illustrasjonI(node);
      const kopi = kopier.get(data.bildeId);
      if (!kopi) return node;
      kopier.delete(data.bildeId);
      originaler.push(kopi.original);
      const mangler = kopi.sladder.filter((s) => !medfulgte.get(data.bildeId)?.includes(s));
      const objekter = [...data.objekter, ...medNyeIder(mangler)];
      return skjema.node('illustrasjon', { data: { ...data, objekter } });
    });
    return {
      utsnitt: new Slice(Fragment.from(noder), utsnitt.openStart, utsnitt.openEnd),
      originaler: await Promise.all(originaler),
    };
  }
}

export function illustrasjonerI({ content }: Slice): Illustrasjon[] {
  return content.content.filter(erIllustrasjon).map(illustrasjonI);
}

/** Filtypene som støttes, med de tapsfrie først. */
export const FORMATER = ['image/png', 'image/webp', 'image/jpeg'] as const;

const utenEndelse = (navn: string) => navn.replace(/\.[^.]*$/, '');
/** Navnet nettleserne gir et bilde som ikke kommer fra en fil. */
export const utenFilnavn = (fil: Blob) =>
  !(fil instanceof File) || utenEndelse(fil.name) === 'image';

/**
 * Filene som skal settes inn fra et utklipp. Tom når det er teksten som gjelder: regneark og
 * tekstbehandlere legger også ved et bilde av den. Filbehandlere legger ved navnet på filen, og
 * noen programmer adressen til bildet. Det er ikke tekst brukeren har kopiert.
 */
export function filerIUtklipp(data: DataTransfer): File[] {
  const filer = [...data.files];
  const linjer = data
    .getData('text/plain')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const navn = new Set(filer.map((f) => f.name.normalize()));
  const erFilnavn = (linje: string) => navn.has((linje.split(/[\\/]/).at(-1) ?? '').normalize());
  const erAdresse = linjer.length === 1 && /^(https?|file|data|blob):\S+$/.test(linjer[0] ?? '');
  if (!erAdresse && !linjer.every(erFilnavn)) return [];

  // Samme bilde kan ligge der i flere formater. Da holder det med det beste.
  const varianter = filer.filter(utenFilnavn);
  if (new Set(varianter.map((f) => f.type)).size < varianter.length) return filer;
  const best = FORMATER.map((type) => varianter.find((f) => f.type === type)).find(Boolean);
  return best ? filer.filter((f) => f === best || !varianter.includes(f)) : filer;
}
