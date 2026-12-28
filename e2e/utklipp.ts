import type { Page } from '@playwright/test';

export interface Utklipp {
  bilder?: { navn: string; type?: string; farge?: string; storrelse?: [number, number] }[];
  tekst?: string;
  html?: string;
}

/** Sender en innliming, et drag eller et slipp med de samme dataene som nettleseren ville gitt. */
export const send = (
  page: Page,
  hendelse: 'paste' | 'dragover' | 'drop',
  { bilder = [], tekst = '', html = '' }: Utklipp,
  punkt = { x: 0, y: 0 },
) =>
  page.evaluate(
    async ({ hendelse, bilder, tekst, html, punkt }) => {
      const data = new DataTransfer();
      for (const { navn, type = 'image/png', farge = '#336699', storrelse } of bilder) {
        const [bredde, hoyde] = storrelse ?? [400, 200];
        const flate = new OffscreenCanvas(bredde, hoyde);
        const ctx = flate.getContext('2d') as OffscreenCanvasRenderingContext2D;
        ctx.fillStyle = farge;
        ctx.fillRect(0, 0, bredde, hoyde);
        const innhold = type.startsWith('image/') ? await flate.convertToBlob({ type }) : 'tekst';
        data.items.add(new File([innhold], navn, { type }));
      }
      if (tekst) data.setData('text/plain', tekst);
      if (html) data.setData('text/html', html);
      const felles = { bubbles: true, cancelable: true };
      (document.activeElement ?? document.body).dispatchEvent(
        hendelse === 'paste'
          ? Object.defineProperty(new Event('paste', { ...felles }), 'clipboardData', {
              value: data,
            })
          : new DragEvent(hendelse, {
              dataTransfer: data,
              clientX: punkt.x,
              clientY: punkt.y,
              ...felles,
            }),
      );
    },
    { hendelse, bilder, tekst, html, punkt },
  );

/** Limer inn der fokus er. */
export const limInn = (page: Page, utklipp: Utklipp) => send(page, 'paste', utklipp);
