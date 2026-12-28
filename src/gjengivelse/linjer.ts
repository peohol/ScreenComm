import type { Skrift } from './fonter';
import type { Tekstmaaler } from './tekstmaal';

export interface Tekststykke {
  tekst: string;
  skrift: Skrift;
}

export interface Linje<S extends Tekststykke> {
  /** Tegnposisjoner i den samlede teksten. `slutt` tar med mellomrom og linjeskift på slutten. */
  start: number;
  slutt: number;
  biter: { stykke: S; tekst: string; x: number; bredde: number }[];
}

/**
 * Der en linje kan brytes: etter mellomrom, og etter enkelte tegn midt i et ord. Reglene er målt i
 * Chromium, slik at linjene faller likt i redigeringsflaten. Øvrige tegn, som / og ., bryter ikke.
 */
const BRUDD = /[ \t\u200b]+|[-?—…](?=[\p{L}\p{N}])|(?<=\S)–(?=[\p{L}\p{N}])/gu;
/** Emoji og østasiatiske tegn kan stå først eller sist på en linje uten mellomrom rundt. */
const FRITTSTAENDE =
  /\p{Emoji_Presentation}|\p{Extended_Pictographic}\ufe0f|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Tegn som følger det foregående, og tegn som følger det neste. */
const LUKKER = /^[\s\u200b\p{Pe}\p{Pf}\p{Po}]/u;
const APNER = /[\s\u200b\p{Ps}\p{Pi}]$/u;
const SLINGRINGSMONN = 0.01;

/** Avstanden mellom tabulatorstoppene, som andel av skriftstørrelsen. Fire tegn i kodeskriften. */
export const TABULATOR = 2.4;

const grafemer = new Intl.Segmenter('nb', { granularity: 'grapheme' });

/** Posisjonene i avsnittet der linjen kan brytes, i stigende rekkefølge. */
function bruddsteder(avsnitt: string): number[] {
  const steder = [...avsnitt.matchAll(BRUDD)].map((treff) => treff.index + treff[0].length);
  if (!FRITTSTAENDE.test(avsnitt)) return steder;
  let forrige = '';
  for (const { segment, index } of grafemer.segment(avsnitt)) {
    const fritt = FRITTSTAENDE.test(segment) || FRITTSTAENDE.test(forrige);
    if (fritt && forrige && !LUKKER.test(segment) && !APNER.test(forrige)) steder.push(index);
    forrige = segment;
  }
  return [...new Set(steder)].sort((a, b) => a - b);
}

/**
 * Bryter teksten til linjer. Et ord som er bredere enn hele linjen, deles mellom to tegn.
 * `storrelse` er skriftstørrelsen til avsnittet og bestemmer tabulatorstoppene. En tabulator er
 * alltid en egen bit.
 */
export function brytLinjer<S extends Tekststykke>(
  stykker: readonly S[],
  bredde: number,
  maaler: Tekstmaaler,
  storrelse: number,
): Linje<S>[] {
  const linjer: Linje<S>[] = [];
  const samlet = stykker.map((s) => s.tekst).join('');
  let linje: Linje<S> = { start: 0, slutt: 0, biter: [] };
  let x = 0;

  const nyLinje = (start: number) => {
    linjer.push(linje);
    linje = { start, slutt: start, biter: [] };
    x = 0;
  };

  /** Deler et tegnområde etter stykkene det går over. */
  const deler = (fra: number, til: number) => {
    const ut: { stykke: S; tekst: string; bredde: number }[] = [];
    let pos = 0;
    for (const stykke of stykker) {
      const tekst = stykke.tekst.slice(Math.max(0, fra - pos), Math.max(0, til - pos));
      if (tekst) ut.push({ stykke, tekst, bredde: maaler.bredde(tekst, stykke.skrift) });
      pos += stykke.tekst.length;
      if (pos >= til) break;
    }
    return ut;
  };
  const sum = (d: { bredde: number }[]) => d.reduce((s, { bredde: b }) => s + b, 0);

  /** Fra x til neste stopp. Er det for smalt til å synes, hopper nettleseren til stoppet etter. */
  const tabulatorbredde = (stykke: S) => {
    const avstand = TABULATOR * storrelse;
    const igjen = avstand - (x % avstand);
    return igjen < maaler.bredde(' ', stykke.skrift) / 2 ? igjen + avstand : igjen;
  };

  const leggTil = (fra: number, til: number) => {
    const biter = deler(fra, til).flatMap((del) =>
      del.tekst.includes('\t')
        ? del.tekst
            .split(/(\t)/)
            .filter(Boolean)
            .map((tekst) => ({ ...del, tekst, bredde: maaler.bredde(tekst, del.stykke.skrift) }))
        : [del],
    );
    for (const del of biter) {
      const forrige = linje.biter.at(-1);
      if (del.tekst === '\t') {
        const bredde = tabulatorbredde(del.stykke);
        linje.biter.push({ ...del, x, bredde });
        x += bredde;
        continue;
      }
      if (forrige?.stykke === del.stykke && forrige.tekst !== '\t') {
        forrige.tekst += del.tekst;
        forrige.bredde += del.bredde;
      } else {
        linje.biter.push({ ...del, x });
      }
      x += del.bredde;
    }
    linje.slutt = til;
  };

  const plasserOrd = (fra: number, til: number) => {
    const synlig = fra + samlet.slice(fra, til).replace(/[ \t\u200b]+$/, '').length;
    const ordbredde = sum(deler(fra, synlig));
    if (x > 0 && x + ordbredde > bredde + SLINGRINGSMONN) nyLinje(fra);
    if (ordbredde <= bredde + SLINGRINGSMONN) {
      leggTil(fra, til);
      return;
    }
    let pos = fra;
    for (const { segment } of grafemer.segment(samlet.slice(fra, synlig))) {
      const neste = pos + segment.length;
      if (x > 0 && x + sum(deler(pos, neste)) > bredde + SLINGRINGSMONN) nyLinje(pos);
      leggTil(pos, neste);
      pos = neste;
    }
    if (synlig < til) leggTil(synlig, til);
  };

  let pos = 0;
  for (const [i, avsnitt] of samlet.split('\n').entries()) {
    if (i > 0) {
      linje.slutt = pos;
      nyLinje(pos);
    }
    let ord = pos;
    for (const sted of bruddsteder(avsnitt)) {
      plasserOrd(ord, pos + sted);
      ord = pos + sted;
    }
    if (ord < pos + avsnitt.length) plasserOrd(ord, pos + avsnitt.length);
    pos += avsnitt.length + 1;
  }
  linjer.push(linje);
  return linjer;
}
