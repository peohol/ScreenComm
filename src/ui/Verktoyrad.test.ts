import { expect, test } from 'vitest';
import { faarPlass } from './Verktoyrad';

const verktoy = [
  { id: 'a', gruppe: '1', viktighet: 1 },
  { id: 'b', gruppe: '1', viktighet: 3 },
  { id: 'c', gruppe: '2', viktighet: 2 },
  { id: 'd', gruppe: '2', viktighet: 4 },
];

test('det minst viktige går først ut, og «Mer» får alltid plass', () => {
  const plass = (bredde: number) => [...faarPlass(verktoy, bredde, 40)];
  expect(plass(1000)).toEqual(['a', 'b', 'c', 'd']);
  // a og c med ett skille og «Mer» bak et skille til: 3 × 40 og to skiller.
  expect(plass(150)).toEqual(['a', 'c']);
  expect(plass(100)).toEqual(['a']);
  expect(plass(0)).toEqual([]);
});
