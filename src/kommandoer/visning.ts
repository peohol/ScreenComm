import { handling, type Kommando } from './kommando';

export type Modus = 'ark' | 'skriving';

export interface Visningsvalg {
  /** 'tilpass' følger bredden på vinduet. */
  zoom: number | 'tilpass';
  /** null når brukeren ikke har valgt. Da får smal skjerm skrivevisning. */
  modus: Modus | null;
}

const NOKKEL = 'screencomm.visning';
const TRINN = [0.5, 0.75, 0.9, 1, 1.25, 1.5, 2] as const;

function lesValg(): Visningsvalg {
  const valg: Visningsvalg = { zoom: 'tilpass', modus: null };
  try {
    const { zoom, modus } = JSON.parse(localStorage.getItem(NOKKEL) ?? '{}');
    if (TRINN.includes(zoom)) valg.zoom = zoom;
    if (modus === 'ark' || modus === 'skriving') valg.modus = modus;
  } catch {
    // Uten lager gjelder standardvalgene.
  }
  return valg;
}

/** Hvordan arket vises. Hører ikke til dokumentet, og huskes i nettleseren. */
class Visning {
  #valg = lesValg();
  /** Det `valg` gir på denne skjermen. Meldes av skriveflaten. */
  #faktisk: { zoom: number; modus: Modus } = { zoom: 1, modus: 'ark' };
  readonly #lyttere = new Set<() => void>();

  /** Kalles rett før visningen endres, slik at skriveflaten kan huske hvor brukeren var. */
  forEndring: (() => void) | null = null;

  readonly lytt = (lytter: () => void) => {
    this.#lyttere.add(lytter);
    return () => this.#lyttere.delete(lytter);
  };
  readonly valg = () => this.#valg;
  readonly faktisk = () => this.#faktisk;

  #meld() {
    for (const lytter of this.#lyttere) lytter();
  }

  sett(endring: Partial<Visningsvalg>) {
    this.forEndring?.();
    this.#valg = { ...this.#valg, ...endring };
    try {
      localStorage.setItem(NOKKEL, JSON.stringify(this.#valg));
    } catch {
      // Valget gjelder likevel til siden lukkes.
    }
    this.#meld();
  }

  meldFaktisk(zoom: number, modus: Modus) {
    if (zoom === this.#faktisk.zoom && modus === this.#faktisk.modus) return;
    this.#faktisk = { zoom, modus };
    this.#meld();
  }

  /** Neste zoomtrinn inn (1) eller ut (-1) fra det som vises nå. */
  trinn(retning: 1 | -1): number | undefined {
    const { zoom } = this.#faktisk;
    return retning > 0
      ? TRINN.find((t) => t > zoom + 0.01)
      : TRINN.findLast((t) => t < zoom - 0.01);
  }
}

export const visning = new Visning();

const zoom = (retning: 1 | -1) =>
  handling(
    () => {
      const trinn = visning.trinn(retning);
      if (trinn) visning.sett({ zoom: trinn });
    },
    () => visning.trinn(retning) !== undefined,
  );

const modus = (id: Modus, navn: string, ikon: string): Kommando => ({
  id,
  navn,
  ikon,
  utfor: handling(() => visning.sett({ modus: id })),
  erPaa: () => visning.faktisk().modus === id,
});

export const visningskommandoer = {
  zoomInn: { id: 'zoom-inn', navn: 'Zoom inn', ikon: 'zoom-inn', utfor: zoom(1) },
  zoomUt: { id: 'zoom-ut', navn: 'Zoom ut', ikon: 'zoom-ut', utfor: zoom(-1) },
  tilpass: {
    id: 'tilpass',
    navn: 'Tilpass til vinduet',
    ikon: 'tilpass',
    utfor: handling(() => visning.sett({ zoom: 'tilpass' })),
    erPaa: () => visning.valg().zoom === 'tilpass',
  },
  enTilEn: {
    id: 'en-til-en',
    navn: 'Full størrelse, 100 %',
    ikon: 'en-til-en',
    utfor: handling(() => visning.sett({ zoom: 1 })),
    erPaa: () => visning.valg().zoom === 1,
  },
  ark: modus('ark', 'Ark med sideskift', 'arkvisning'),
  skriving: modus('skriving', 'Sammenhengende', 'skrivevisning'),
} satisfies Record<string, Kommando>;
