import { readdirSync, readFileSync } from 'node:fs';
import { Fontsett } from '../gjengivelse/fonter';
import { Tekstmaaler } from '../gjengivelse/tekstmaal';

const MAPPE = new URL('../design/fonter/', import.meta.url);

/** Samme fontfiler som appen bruker, lest fra disk. */
export const testmaaler = new Tekstmaaler(
  new Fontsett(
    new Map(
      readdirSync(MAPPE)
        .filter((f) => f.endsWith('.ttf'))
        .map((f) => [f.replace('.ttf', ''), new Uint8Array(readFileSync(new URL(f, MAPPE)))]),
    ),
  ),
);
