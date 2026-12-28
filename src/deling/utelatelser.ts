import { nummerer } from '../dokument/nummerering';
import { snitt } from '../dokument/rekt';
import type { Blokk, Illustrasjon, Objekttype } from '../dokument/skjema';
import { synligeIllustrasjoner } from '../geometri/innhold';
import type { Skjultarsak } from '../geometri/synlighet';

type Skjulttype = Exclude<Objekttype, 'sladd'> | 'kommentar' | 'peker';

export interface Skjultdel {
  id: string;
  type: Skjulttype;
  arsak: Skjultarsak;
  /** Teksten i en kommentar eller tekstboks, så brukeren kjenner den igjen. */
  tekst: string | null;
  /** Bare en del av streken er borte. Resten deles. */
  delvis: boolean;
}

/** Det som ikke blir med fra én illustrasjon når dokumentet deles. */
export interface Utelatelse {
  illustrasjonId: string;
  bildenummer: number;
  beskaaret: boolean;
  /** Antall sladdede områder i utsnittet, også dem som er tegnet på en annen visning av samme bilde. */
  sladder: number;
  skjult: Skjultdel[];
}

/** Regnes ut med de samme reglene som selve fjerningen, så oversikten alltid stemmer. */
export function utelatelser(blokker: readonly Blokk[]): Utelatelse[] {
  const synligheter = synligeIllustrasjoner(blokker);
  const { bilder } = nummerer(blokker);
  return blokker.flatMap((blokk): Utelatelse[] => {
    const synlighet = blokk.type === 'illustrasjon' && synligheter.get(blokk.id);
    if (!synlighet) return [];
    const { synlig, skjult } = synlighet;
    const { beskjaering: b, kildestorrelse: k } = blokk;
    const beskaaret = b.x > 0 || b.y > 0 || b.bredde < k.bredde || b.hoyde < k.hoyde;
    const sladder = synlig.objekter.filter((o) => o.type === 'sladd' && snitt(o.rekt, b)).length;
    if (!beskaaret && sladder === 0 && skjult.size === 0) return [];

    const igjen = new Set(synlig.objekter.map((o) => o.id.replace(/:\d+$/, '')));
    return [
      {
        illustrasjonId: blokk.id,
        bildenummer: bilder.get(blokk.id) ?? 0,
        beskaaret,
        sladder,
        skjult: deler(blokk, igjen).flatMap((del) => {
          const arsak = skjult.get(del.id);
          return arsak ? [{ ...del, arsak, delvis: igjen.has(del.id) }] : [];
        }),
      },
    ];
  });
}

type Del = Pick<Skjultdel, 'id' | 'type' | 'tekst'>;

/** Pekerne nevnes bare når boksen deles. Ellers er det nok å si at boksen er borte. */
const deler = ({ objekter, kommentarer }: Illustrasjon, igjen: ReadonlySet<string>): Del[] => [
  ...kommentarer.map((k) => ({ id: k.id, type: 'kommentar' as const, tekst: k.tekst })),
  ...objekter.flatMap((o): Del[] => {
    if (o.type === 'sladd') return [];
    if (o.type !== 'tekstboks') return [{ id: o.id, type: o.type, tekst: null }];
    return [
      { id: o.id, type: o.type, tekst: o.tekst },
      ...o.pekere
        .filter(() => igjen.has(o.id))
        .map((p) => ({ id: p.id, type: 'peker' as const, tekst: null })),
    ];
  }),
];
