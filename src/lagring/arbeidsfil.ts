import { strToU8, type Unzipped, unzipSync, Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { nyId } from '../dokument/lag';
import { Dokumentfeil, lesDokument } from '../dokument/les';
import { illustrasjoner } from '../dokument/nummerering';
import type { Dokument } from '../dokument/skjema';
import { BILDEGRENSER, type Bildekilde, lagBildekilde, sha256 } from './bildekilde';
import { bildeIder, type Lagret } from './lager';

/**
 * Arbeidsfilen er en ZIP med:
 * - `arbeidsfil.json`: hva filen er, versjonen av arkivet, og SHA-256 av dokumentet
 * - `dokument.json`: dokumentet, i samme format som i lageret
 * - `bilder/<id>`: originalene, der id-en er SHA-256 av innholdet
 *
 * Kontrollsummene gjør at en skade alltid blir oppdaget, også når filen lar seg pakke ut.
 */
export const ARBEIDSFILENDELSE = 'screencomm';
const ARBEIDSFILTYPE = 'application/x-screencomm';
const ARKIVVERSJON = 1;
const INNHOLDSLISTE = 'arbeidsfil.json';
const DOKUMENT = 'dokument.json';
const bildesti = (id: string) => `bilder/${id}`;

const MB = 1024 * 1024;
const GRENSER = { innholdsliste: 10_000, dokument: 200 * MB, samlet: 1024 * MB } as const;

/** Meldingen er skrevet for brukeren. */
export class Arbeidsfilfeil extends Error {
  override name = 'Arbeidsfilfeil';
}

const skadet = () => new Arbeidsfilfeil('Arbeidsfilen er skadet og kan ikke åpnes.');
const forStor = () => new Arbeidsfilfeil('Arbeidsfilen er større enn 1 GB og kan ikke åpnes.');

/**
 * Pakker aktivt dokument med originalene. Bildene leses ett om gangen, så minnebruken følger det
 * største bildet, ikke hele dokumentet.
 */
export async function lagArbeidsfil(
  dokument: Dokument,
  hentBilde: (id: string) => Promise<Bildekilde | undefined>,
): Promise<Blob> {
  // En arbeidsfil som ikke kan åpnes igjen, er verre enn ingen.
  const tekst = strToU8(JSON.stringify(lesDokument(dokument))) as Uint8Array<ArrayBuffer>;
  const deler: Blob[] = [];
  let feil: Error | null = null;
  const zip = new Zip((arsak, data) => {
    if (arsak) feil = arsak;
    else deler.push(new Blob([data as Uint8Array<ArrayBuffer>]));
  });
  const skriv = (fil: ZipPassThrough | ZipDeflate, data: Uint8Array) => {
    zip.add(fil);
    fil.push(data, true);
    if (feil) throw feil;
  };

  const liste = { app: 'ScreenComm', arkiv: ARKIVVERSJON, dokument: await sha256(tekst) };
  skriv(new ZipPassThrough(INNHOLDSLISTE), strToU8(JSON.stringify(liste)));
  skriv(new ZipDeflate(DOKUMENT), tekst);
  for (const id of bildeIder(dokument)) {
    const bilde = await hentBilde(id);
    if (!bilde) {
      throw new Arbeidsfilfeil('Et bilde i dokumentet mangler, så arbeidsfilen kan ikke lages.');
    }
    // Bildene er komprimert fra før.
    skriv(new ZipPassThrough(bildesti(id)), new Uint8Array(await bilde.blob.arrayBuffer()));
  }
  zip.end();
  const fil = new Blob(deler, { type: ARBEIDSFILTYPE });
  if (fil.size > GRENSER.samlet) {
    throw new Arbeidsfilfeil('Dokumentet er større enn 1 GB. Del det i flere dokumenter.');
  }
  return fil;
}

/** Leser en fil utenfra. Resultatet er et nytt dokument med egen id, så ingenting overskrives. */
export async function lesArbeidsfil(fil: Blob, lagBilde = lagBildekilde): Promise<Lagret> {
  if (fil.size > GRENSER.samlet) throw forStor();
  const arkiv = await fil.arrayBuffer().then(
    (data) => new Uint8Array(data),
    () => {
      throw new Arbeidsfilfeil('Filen kunne ikke leses. Den kan være flyttet eller slettet.');
    },
  );
  const pakkUt = (navn: string, grense: number) => pakkUtEn(arkiv, navn, grense);

  const liste = lesJson(pakkUt(INNHOLDSLISTE, GRENSER.innholdsliste)) as {
    app?: unknown;
    arkiv?: unknown;
    dokument?: unknown;
  } | null;
  if (liste?.app !== 'ScreenComm' || typeof liste.arkiv !== 'number') throw skadet();
  if (liste.arkiv > ARKIVVERSJON) {
    throw new Arbeidsfilfeil(
      'Arbeidsfilen er laget med en nyere versjon av ScreenComm. Last siden på nytt og prøv igjen.',
    );
  }

  const tekst = pakkUt(DOKUMENT, GRENSER.dokument);
  if ((await sha256(tekst)) !== liste.dokument) throw skadet();
  let dokument: Dokument;
  try {
    dokument = lesDokument(lesJson(tekst));
  } catch (feil) {
    if (feil instanceof Dokumentfeil && feil.arsak === 'nyere-format') {
      throw new Arbeidsfilfeil(feil.message);
    }
    throw skadet();
  }

  const bilder = new Map<string, Bildekilde>();
  let samlet = tekst.length;
  for (const id of bildeIder(dokument)) {
    const data = pakkUt(bildesti(id), BILDEGRENSER.filstorrelse);
    samlet += data.length;
    if (samlet > GRENSER.samlet) throw forStor();
    const bilde = await lagBilde(new Blob([data]));
    if (bilde.id !== id) throw skadet();
    bilder.set(id, bilde);
  }
  const stemmer = illustrasjoner(dokument.blokker).every(({ bildeId, kildestorrelse }) => {
    const storrelse = bilder.get(bildeId)?.storrelse;
    return storrelse?.bredde === kildestorrelse.bredde && storrelse.hoyde === kildestorrelse.hoyde;
  });
  if (!stemmer) throw skadet();
  return { dokument: { ...dokument, id: nyId(), revisjon: 0 }, bilder };
}

/** Pakker ut én fil, og bare den. Størrelsen er kontrollert før det settes av minne. */
function pakkUtEn(arkiv: Uint8Array, navn: string, grense: number): Uint8Array<ArrayBuffer> {
  let ut: Unzipped;
  let antall = 0;
  try {
    ut = unzipSync(arkiv, {
      filter: (fil) => {
        if (fil.name !== navn) return false;
        antall += 1;
        if (Math.max(fil.size, fil.originalSize) > grense) throw forStor();
        return antall === 1;
      },
    });
  } catch (feil) {
    if (feil instanceof Arbeidsfilfeil) throw feil;
    const erZip = arkiv[0] === 0x50 && arkiv[1] === 0x4b;
    throw erZip ? skadet() : new Arbeidsfilfeil('Filen er ikke en arbeidsfil fra ScreenComm.');
  }
  const data = ut[navn];
  if (!data && navn === INNHOLDSLISTE) {
    throw new Arbeidsfilfeil('Filen er ikke en arbeidsfil fra ScreenComm.');
  }
  if (!data || antall !== 1) throw skadet();
  return data as Uint8Array<ArrayBuffer>;
}

function lesJson(data: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
  } catch {
    throw skadet();
  }
}
