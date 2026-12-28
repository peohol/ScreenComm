import { tekstfarge } from '../design/dokumentstil';

const HVIT = '#FFFFFF';
/** Blekk på lyse bakgrunner og hvit på mørke, slik at teksten alltid kan leses. */
export function lesbarTekstfarge(bakgrunn: string | null): string {
  if (!bakgrunn) return tekstfarge;
  const lysstyrke = (farge: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
      const k = Number.parseInt(farge.slice(i, i + 2), 16) / 255;
      return k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [bak, blekk] = [lysstyrke(bakgrunn), lysstyrke(tekstfarge)];
  return 1.05 / (bak + 0.05) > (bak + 0.05) / (blekk + 0.05) ? HVIT : tekstfarge;
}
