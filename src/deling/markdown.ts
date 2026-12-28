import { Arkiv } from '../dokument/arkiv';
import type { Illustrasjon } from '../dokument/skjema';
import { filnavn, visningstittel } from '../dokument/tittel';
import type { Tekstmaaler } from '../gjengivelse/tekstmaal';
import type { Delingsgrunnlag } from './klargjoring';
import { bildefilnavn, bildeoppsett, type Delingsfil, lagPng } from './png';
import {
  type Merke,
  paaEnLinje,
  type Skrivemaate,
  skrivEnkel,
  skrivTekst,
  UTEN_TEKST,
} from './tekst';

const TEGN: Partial<Record<Merke, string>> = { fet: '**', kursiv: '*', gjennomstreket: '~~' };
const TAGGER: Record<Merke, string> = {
  fet: 'strong',
  kursiv: 'em',
  gjennomstreket: 'del',
  utheving: 'mark',
};

const MARKDOWN: Skrivemaate = {
  rens: (tekst, forst) => {
    const rent = tekst
      .replace(/[\\`*~[\]]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\$&')
      .replace(/<(?=[a-z/!?])|&(?=#|\w+;)/gi, '\\$&');
    if (!forst) return rent;
    // Det som ellers ville blitt overskrift, sitat, liste, skillelinje eller tabell.
    return rent
      .trimStart()
      .replace(/^(#{1,6}(?=\s|$)|>|[-+](?=\s|$)|[-=:|](?=[-=:|\s]*$))/, '\\$1')
      .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2');
  },
  strykerLuftIKode: true,
  // Midt i et ord er stjerner ikke alltid gyldig Markdown. Taggene virker overalt.
  merk: (tekst, merke, fritt) => {
    const tegn = fritt && TEGN[merke];
    return tegn ? `${tegn}${tekst}${tegn}` : `<${TAGGER[merke]}>${tekst}</${TAGGER[merke]}>`;
  },
  // Et tegn # til slutt ville ellers blitt lest som en del av overskriften og forsvunnet.
  overskrift: (niva, tekst) =>
    `${'#'.repeat(niva)} ${tekst.trim().replace(/(^|\s)(#+)$/, '$1\\$2')}`,
  linjeskift: '  \n',
};

const BILDEMAPPE = 'bilder';

/** Dokumentet som Markdown, med relative stier til bildene i pakken. */
export function lagMarkdown({ dokument, numre }: Pick<Delingsgrunnlag, 'dokument' | 'numre'>) {
  return skrivTekst(dokument, MARKDOWN, { bilde: (ill) => beskriv(ill, numre) });
}

/**
 * Kommentarene står som tekst under bildet og er derfor ikke tegnet i bildefilen. Teksten i
 * tekstbokser er synlig i bildet, og står bare i alternativteksten.
 */
function beskriv(illustrasjon: Illustrasjon, numre: Delingsgrunnlag['numre']): string {
  const { id, objekter, kommentarer } = illustrasjon;
  const bokser = objekter.flatMap((o) =>
    o.type === 'tekstboks' && o.tekst.trim() ? [`«${paaEnLinje(o.tekst)}»`] : [],
  );
  const alt = bokser.length > 0 ? `Skjermbilde med teksten ${bokser.join(' og ')}` : 'Skjermbilde';
  return [
    `![${MARKDOWN.rens(alt, false)}](${BILDEMAPPE}/${bildefilnavn(id, numre)})`,
    `**Bilde ${numre.bilder.get(id)}**`,
    ...kommentarer.map((k) => {
      const tekst = skrivEnkel(k.tekst.trim(), MARKDOWN) || UTEN_TEKST;
      return `**Kommentar ${numre.kommentarer.get(k.id)}:** ${tekst}`;
    }),
  ].join('\n\n');
}

/** ZIP med dokumentet og ferdig markerte bilder. */
export async function lagMarkdownpakke(
  grunnlag: Delingsgrunnlag,
  maaler: Tekstmaaler,
): Promise<Delingsfil> {
  const tittel = visningstittel(grunnlag.dokument);
  const arkiv = new Arkiv();
  arkiv.leggTilTekst(filnavn(tittel, 'md'), new TextEncoder().encode(lagMarkdown(grunnlag)));
  for (const id of grunnlag.numre.bilder.keys()) {
    const oppsett = bildeoppsett(grunnlag, id, maaler, 'uten forklaring');
    await arkiv.leggTilBilde(
      `${BILDEMAPPE}/${bildefilnavn(id, grunnlag.numre)}`,
      await lagPng(oppsett, grunnlag, maaler),
    );
  }
  return { navn: filnavn(tittel, 'zip'), innhold: arkiv.ferdig() };
}
