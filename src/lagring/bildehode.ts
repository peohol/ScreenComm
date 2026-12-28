import type { Storrelse } from '../dokument/skjema';

export type Bildetype = 'image/png' | 'image/jpeg' | 'image/webp';

export interface Bildehode {
  type: Bildetype;
  /** Slik målene står i filen, før EXIF-orienteringen er brukt. */
  storrelse: Storrelse;
}

/**
 * Leser type og mål rett fra filens første byte, uten å pakke ut bildet. Da kan en liten fil som
 * utgir seg for å være enorm, avvises før nettleseren setter av minne til den.
 */
export function lesBildehode(data: Uint8Array): Bildehode | null {
  const tall = new DataView(data.buffer, data.byteOffset, data.byteLength);
  try {
    return lesPng(tall) ?? lesJpeg(tall) ?? lesWebp(tall);
  } catch (feil) {
    // DataView kaster RangeError når filen slutter for tidlig.
    if (feil instanceof RangeError) return null;
    throw feil;
  }
}

const hode = (type: Bildetype, bredde: number, hoyde: number): Bildehode => ({
  type,
  storrelse: { bredde, hoyde },
});

const merke = (tall: DataView, fra: number): string =>
  String.fromCharCode(...[0, 1, 2, 3].map((i) => tall.getUint8(fra + i)));

function lesPng(tall: DataView): Bildehode | null {
  if (tall.getUint32(0) !== 0x89504e47 || tall.getUint32(4) !== 0x0d0a1a0a) return null;
  if (merke(tall, 12) !== 'IHDR') return null;
  return hode('image/png', tall.getUint32(16), tall.getUint32(20));
}

function lesJpeg(tall: DataView): Bildehode | null {
  if (tall.getUint16(0) !== 0xffd8) return null;
  let sted = 2;
  while (tall.getUint8(sted) === 0xff) {
    const kode = tall.getUint8(sted + 1);
    if (kode === 0xff) {
      sted += 1;
      continue;
    }
    // SOF0–SOF15 bærer målene. C4, C8 og CC ligger i samme område, men betyr noe annet.
    if (kode >= 0xc0 && kode <= 0xcf && kode !== 0xc4 && kode !== 0xc8 && kode !== 0xcc) {
      return hode('image/jpeg', tall.getUint16(sted + 7), tall.getUint16(sted + 5));
    }
    sted += 2 + tall.getUint16(sted + 2);
  }
  return null;
}

function lesWebp(tall: DataView): Bildehode | null {
  if (merke(tall, 0) !== 'RIFF' || merke(tall, 8) !== 'WEBP') return null;
  const fjorten = (fra: number) => tall.getUint16(fra, true) & 0x3fff;
  switch (merke(tall, 12)) {
    case 'VP8X': {
      const tjuefire = (fra: number) => tall.getUint16(fra, true) + (tall.getUint8(fra + 2) << 16);
      return hode('image/webp', tjuefire(24) + 1, tjuefire(27) + 1);
    }
    case 'VP8L': {
      const bit = tall.getUint32(21, true);
      return hode('image/webp', (bit & 0x3fff) + 1, ((bit >>> 14) & 0x3fff) + 1);
    }
    case 'VP8 ':
      return hode('image/webp', fjorten(26), fjorten(28));
    default:
      return null;
  }
}
