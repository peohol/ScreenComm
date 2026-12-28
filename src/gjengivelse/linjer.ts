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
const BRUDD = / +|[-?—…](?=[\p{L}\p{N}])|(?<=\S)–(?=[\p{L}\p{N}])/gu;
const SLINGRINGSMONN = 0.01;

/** Bryter teksten til linjer. Et ord som er bredere enn hele linjen, deles mellom to tegn. */
export function brytLinjer<S extends Tekststykke>(
  stykker: readonly S[],
  bredde: number,
  maaler: Tekstmaaler,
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

  const leggTil = (fra: number, til: number) => {
    for (const del of deler(fra, til)) {
      const forrige = linje.biter.at(-1);
      if (forrige?.stykke === del.stykke) {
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
    const synlig = fra + samlet.slice(fra, til).replace(/ +$/, '').length;
    const ordbredde = sum(deler(fra, synlig));
    if (x > 0 && x + ordbredde > bredde + SLINGRINGSMONN) nyLinje(fra);
    if (ordbredde <= bredde + SLINGRINGSMONN) {
      leggTil(fra, til);
      return;
    }
    let pos = fra;
    for (const tegn of samlet.slice(fra, synlig)) {
      const neste = pos + tegn.length;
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
    for (const treff of avsnitt.matchAll(BRUDD)) {
      const slutt = pos + treff.index + treff[0].length;
      plasserOrd(ord, slutt);
      ord = slutt;
    }
    if (ord < pos + avsnitt.length) plasserOrd(ord, pos + avsnitt.length);
    pos += avsnitt.length + 1;
  }
  linjer.push(linje);
  return linjer;
}
