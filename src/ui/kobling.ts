import type { Okt } from '../lagring/okt';
import type { Redaktor } from '../redigering/redaktor';

/** Skrivefeltet utenfor arket som har fokus, for eksempel tittelen. */
const aktivtFelt = () => document.activeElement?.closest('input, textarea') ?? null;

/**
 * Kobler redigeringen til det åpne dokumentet, slik at det som skrives, blir lagret, og bytte av
 * dokument vises. Returnerer en funksjon som kobler fra igjen.
 */
export function kobleOkt(okt: Okt, redaktor: Redaktor): () => void {
  // Lytteren kalles også når bare markøren flyttes. Innholdet er samme objekt til det er endret.
  let kjent = redaktor.avledet.innhold;
  let vises = false;
  let dokumentId: string | null = null;

  const rullebeholder = () => redaktor.visning?.dom.closest('.skrivebord');

  const frakoble = okt.koble({
    les: () => redaktor.avledet.innhold,
    posisjon: () => ({
      markor: redaktor.tilstand.selection.head,
      rulling: rullebeholder()?.scrollTop ?? 0,
    }),
    vis: (dokument, posisjon) => {
      vises = true;
      redaktor.vis(dokument, posisjon?.markor);
      vises = false;
      kjent = redaktor.avledet.innhold;
      const erBytte = dokument.id !== dokumentId;
      const feltForBytte = dokumentId === null ? null : aktivtFelt();
      dokumentId = dokument.id;
      if (!erBytte) return;
      // Arkene må være tegnet før flaten er lang nok til å rulles.
      requestAnimationFrame(() => {
        // Har brukeren alt begynt i et annet felt, ville det som skrives, havnet på arket.
        const iAnnetFelt = aktivtFelt() !== null && aktivtFelt() !== feltForBytte;
        if (!iAnnetFelt && !document.querySelector(':popover-open:not(.verktoytips)'))
          redaktor.visning?.dom.focus({ preventScroll: true });
        rullebeholder()?.scrollTo({ top: posisjon?.rulling ?? 0, behavior: 'instant' });
      });
    },
  });
  const slutt = redaktor.lytt(() => {
    const { innhold } = redaktor.avledet;
    if (vises || innhold === kjent) return;
    kjent = innhold;
    okt.endret();
  });
  return () => {
    slutt();
    frakoble();
  };
}
