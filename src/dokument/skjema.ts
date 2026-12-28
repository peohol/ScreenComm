/**
 * Dokumentmodellen. Skjemaet er eneste kilde til både typene og valideringen av alt som
 * leses inn fra lager eller arbeidsfil. Se docs/arkitektur.md for hva feltene betyr samlet.
 *
 * Alle mål i en illustrasjon er i kildepiksler: originalbildets piksler etter at
 * EXIF-orienteringen er brukt, med origo øverst til venstre. Mål på arket er i punkt (1/72 tomme).
 */
import * as v from 'valibot';

export const FORMATVERSJON = 1;

export const GRENSER = {
  blokker: 20_000,
  tegnPerTekst: 1_000_000,
  objekterPerIllustrasjon: 5_000,
  punkterPerStrek: 20_000,
  koordinat: 1_000_000,
  bildeside: 32_767,
} as const;

const id = v.pipe(v.string(), v.minLength(1), v.maxLength(100));
const tekst = v.pipe(v.string(), v.maxLength(GRENSER.tegnPerTekst));
const koordinat = v.pipe(
  v.number(),
  v.finite(),
  v.minValue(-GRENSER.koordinat),
  v.maxValue(GRENSER.koordinat),
);
const lengde = v.pipe(koordinat, v.minValue(0));
const positivLengde = v.pipe(koordinat, v.gtValue(0));
const bildeside = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(GRENSER.bildeside));
const andel = v.pipe(v.number(), v.minValue(0), v.maxValue(1));
const tidspunkt = v.pipe(v.string(), v.isoTimestamp());

export const fargeSkjema = v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/i));
const punkt = v.strictObject({ x: koordinat, y: koordinat });
const rekt = v.strictObject({
  x: koordinat,
  y: koordinat,
  bredde: lengde,
  hoyde: lengde,
});
const synligRekt = v.strictObject({
  x: koordinat,
  y: koordinat,
  bredde: positivLengde,
  hoyde: positivLengde,
});

// --- Tekst ---

const tekstbit = v.strictObject({
  /** Linjeskift i et avsnitt skrives som \n. */
  tekst,
  fet: v.optional(v.literal(true)),
  kursiv: v.optional(v.literal(true)),
  gjennomstreket: v.optional(v.literal(true)),
  kode: v.optional(v.literal(true)),
  farge: v.optional(fargeSkjema),
  utheving: v.optional(fargeSkjema),
});

const tekstblokk = v.strictObject({
  type: v.literal('tekst'),
  stil: v.picklist(['brodtekst', 'overskrift1', 'overskrift2', 'overskrift3', 'kode']),
  /** Lister er flate: hvert punkt er en egen blokk med nivå. Bare brødtekst kan ha liste. */
  liste: v.nullable(
    v.strictObject({
      type: v.picklist(['punkt', 'nummer']),
      niva: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(8)),
    }),
  ),
  innhold: v.array(tekstbit),
});

const sideretning = v.picklist(['staende', 'liggende']);

/** Alt etter skiftet, frem til neste, bruker sideretningen som er angitt her. */
const sideskift = v.strictObject({ type: v.literal('sideskift'), retning: sideretning });

// --- Illustrasjon ---

const felles = {
  id,
  /**
   * 'bilde' når objektet lå helt innenfor det synlige bildet sist det ble plassert, ellers
   * 'utvendig'. Settes av redigeringen, aldri av beskjæring, slik at en boks brukeren bevisst
   * la utenfor kan skilles fra en markering som er skåret bort.
   */
  forankring: v.picklist(['bilde', 'utvendig']),
  dekkevne: andel,
};

const strek = { farge: fargeSkjema, tykkelse: positivLengde };

const frihand = v.strictObject({
  ...felles,
  ...strek,
  type: v.literal('frihand'),
  penn: v.picklist(['penn', 'markering']),
  punkter: v.pipe(v.array(punkt), v.minLength(1), v.maxLength(GRENSER.punkterPerStrek)),
});

const linje = v.strictObject({
  ...felles,
  ...strek,
  type: v.literal('linje'),
  fra: punkt,
  til: punkt,
  /** 'slutt' gir pilspiss ved `til`. */
  spisser: v.picklist(['ingen', 'slutt', 'begge']),
});

const rektangel = v.strictObject({
  ...felles,
  ...strek,
  type: v.literal('rektangel'),
  rekt,
  hjorneradius: lengde,
  fyll: v.nullable(fargeSkjema),
});

const ellipse = v.strictObject({
  ...felles,
  ...strek,
  type: v.literal('ellipse'),
  rekt,
  fyll: v.nullable(fargeSkjema),
});

const peker = v.strictObject({ id, maal: punkt });

const tekstboks = v.strictObject({
  ...felles,
  type: v.literal('tekstboks'),
  /** Høyden følger teksten og oppdateres av redigeringen når tekst, bredde eller skrift endres. */
  rekt,
  tekst,
  skriftstorrelse: positivLengde,
  tekstfarge: fargeSkjema,
  bakgrunn: v.nullable(fargeSkjema),
  ramme: v.nullable(v.strictObject(strek)),
  hjorneradius: lengde,
  pekerstrek: v.strictObject(strek),
  /** Tom liste gir en vanlig tekstboks. */
  pekere: v.array(peker),
});

const detaljutsnitt = v.strictObject({
  ...felles,
  type: v.literal('utsnitt'),
  kilde: synligRekt,
  maal: synligRekt,
  ramme: v.strictObject(strek),
  forbindelse: v.boolean(),
});

/** Fjerner pikslene i alle delingsformater. Er alltid helt dekkende. */
const sladd = v.strictObject({ id, type: v.literal('sladd'), rekt });

const objekt = v.variant('type', [
  frihand,
  linje,
  rektangel,
  ellipse,
  tekstboks,
  detaljutsnitt,
  sladd,
]);

const kommentar = v.strictObject({ id, punkt, tekst, farge: fargeSkjema });

const illustrasjon = v.strictObject({
  type: v.literal('illustrasjon'),
  id,
  bildeId: id,
  /** Kopiert fra bildekilden (som aldri endres), slik at geometri kan regnes uten å åpne den. */
  kildestorrelse: v.strictObject({ bredde: bildeside, hoyde: bildeside }),
  /** Synlig del av originalen. Hele bildet når det ikke er beskåret. */
  beskjaering: synligRekt,
  /** Ønsket bredde på arket for den synlige delen, i punkt. null = automatisk. */
  visningsbredde: v.nullable(positivLengde),
  /** Bakerst først. */
  objekter: v.pipe(v.array(objekt), v.maxLength(GRENSER.objekterPerIllustrasjon)),
  /** Rekkefølgen her er rekkefølgen i listen under bildet. Numre lagres aldri. */
  kommentarer: v.pipe(v.array(kommentar), v.maxLength(GRENSER.objekterPerIllustrasjon)),
});

// --- Dokument ---

const blokk = v.variant('type', [tekstblokk, illustrasjon, sideskift]);

export const dokumentSkjema = v.strictObject({
  format: v.literal(FORMATVERSJON),
  id,
  /** Øker med én for hver bekreftet lagring. Brukes til å oppdage at en annen fane har lagret. */
  revisjon: v.pipe(v.number(), v.integer(), v.minValue(0)),
  tittel: v.pipe(v.string(), v.maxLength(500)),
  opprettet: tidspunkt,
  endret: tidspunkt,
  /** Sideretning frem til første sideskift. */
  retning: sideretning,
  blokker: v.pipe(v.array(blokk), v.maxLength(GRENSER.blokker)),
});

export type Dokument = v.InferOutput<typeof dokumentSkjema>;
export type Blokk = v.InferOutput<typeof blokk>;
export type Tekstblokk = v.InferOutput<typeof tekstblokk>;
export type Tekststil = Tekstblokk['stil'];
export type Tekstbit = v.InferOutput<typeof tekstbit>;
export type Sideskift = v.InferOutput<typeof sideskift>;
export type Sideretning = v.InferOutput<typeof sideretning>;
export type Illustrasjon = v.InferOutput<typeof illustrasjon>;
export type Objekt = v.InferOutput<typeof objekt>;
export type Objekttype = Objekt['type'];
export type ObjektAv<T extends Objekttype> = Extract<Objekt, { type: T }>;
export type Peker = v.InferOutput<typeof peker>;
export type Kommentar = v.InferOutput<typeof kommentar>;
export type Punkt = v.InferOutput<typeof punkt>;
export type Rekt = v.InferOutput<typeof rekt>;
export type Storrelse = Illustrasjon['kildestorrelse'];
