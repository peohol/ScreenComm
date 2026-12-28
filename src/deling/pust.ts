/** Så lenge kan eksporten arbeide før siden får tegne og svare på det brukeren gjør. */
const LENGST = 12;
let sist = 0;

/** Slipper nettleseren til når det er en stund siden sist. Kalles ofte i lange løkker. */
export async function pust(): Promise<void> {
  if (performance.now() - sist < LENGST) return;
  await new Promise<void>((ferdig) => {
    const kanal = new MessageChannel();
    kanal.port1.onmessage = () => {
      kanal.port1.close();
      ferdig();
    };
    kanal.port2.postMessage(null);
  });
  sist = performance.now();
}
