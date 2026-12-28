import { expect, it } from 'vitest';
import { lesBildehode } from './bildehode';

const tegn = (tekst: string) => [...tekst].map((t) => t.charCodeAt(0));
const PNG = [0x89, ...tegn('PNG'), 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...tegn('IHDR')];
const RIFF = [...tegn('RIFF'), 0, 0, 0, 0, ...tegn('WEBP')];

// Målene er 1600 × 900 i alle: 0x0640 × 0x0384. WebP lagrer noen av dem minus én.
it.each([
  ['PNG', 'image/png', [...PNG, 0, 0, 0x06, 0x40, 0, 0, 0x03, 0x84]],
  [
    'JPEG med et annet segment først',
    'image/jpeg',
    [0xff, 0xd8, 0xff, 0xe1, 0, 4, 1, 2, 0xff, 0xc2, 0, 17, 8, 0x03, 0x84, 0x06, 0x40],
  ],
  [
    'WebP (VP8X)',
    'image/webp',
    [...RIFF, ...tegn('VP8X'), 10, 0, 0, 0, 0, 0, 0, 0, 0x3f, 0x06, 0, 0x83, 0x03, 0],
  ],
  [
    'WebP (VP8)',
    'image/webp',
    [...RIFF, ...tegn('VP8 '), 0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a, 0x40, 0x06, 0x84, 0x03],
  ],
  // Bredde − 1 = 0x63f i de 14 laveste bitene, høyde − 1 = 0x383 i de 14 neste: 0x00e0c63f.
  [
    'WebP (VP8L)',
    'image/webp',
    [...RIFF, ...tegn('VP8L'), 0, 0, 0, 0, 0x2f, 0x3f, 0xc6, 0xe0, 0x00],
  ],
])('leser mål fra %s', (_, type, data) => {
  expect(lesBildehode(new Uint8Array(data))).toEqual({
    type,
    storrelse: { bredde: 1600, hoyde: 900 },
  });
});

it.each([
  ['SVG', tegn('<svg xmlns="http://www.w3.org/2000/svg"/>')],
  ['avkuttet PNG', PNG],
  ['tom fil', []],
])('avviser %s', (_, data) => {
  expect(lesBildehode(new Uint8Array(data))).toBeNull();
});
