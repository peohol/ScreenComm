import { finnIllustrasjon } from '../../redigering/historikk';
import type { Redaktor } from '../../redigering/redaktor';
import { type Grense, naermesteGrense, Slippmerke } from '../../redigering/slippsted';

/** Så langt pekeren må flyttes før det er et drag og ikke et klikk. */
const TERSKEL = 4;
/** Avstanden fra kanten der dokumentet begynner å rulle, og farten helt i kanten, per bilde. */
const RULLEKANT = 72;
const RULLEFART = 18;
const SPOKE = { bredde: 180, hoyde: 140 };

/**
 * Flytter en illustrasjon med mus, penn eller finger. Dokumentet endres først når den slippes, så
 * et avbrutt drag ikke etterlater noe.
 */
export function begynnFlytting(redaktor: Redaktor, id: string, start: PointerEvent) {
  const { visning } = redaktor;
  const figur = start.target instanceof Element && start.target.closest('figure');
  if (!visning || !figur) return;

  const merke = new Slippmerke();
  const lyttere = new AbortController();
  const rulleflate = finnRulleflate(visning.dom);
  let peker = start;
  let spoke: HTMLElement | null = null;
  let bilde = 0;

  /** Null når illustrasjonen ville blitt stående der den er. */
  const maal = (): Grense | null => {
    const fra = finnIllustrasjon(redaktor.tilstand, id)?.pos;
    const grense = naermesteGrense(visning, peker.clientY);
    return fra === undefined || grense?.pos === fra || grense?.pos === fra + 1 ? null : grense;
  };
  const tegn = () => {
    bilde = requestAnimationFrame(tegn);
    if (spoke) spoke.style.translate = `${peker.clientX}px ${peker.clientY}px`;
    const { top, bottom } = rulleflate.getBoundingClientRect();
    const opp = Math.max(0, top) + RULLEKANT - peker.clientY;
    const ned = peker.clientY - Math.min(innerHeight, bottom) + RULLEKANT;
    const andel = Math.min(1, Math.max(opp, ned) / RULLEKANT);
    if (andel > 0) rulleflate.scrollBy(0, (ned > opp ? 1 : -1) * andel * RULLEFART);
    merke.vis(maal());
  };
  const slutt = () => {
    lyttere.abort();
    cancelAnimationFrame(bilde);
    merke.skjul();
    spoke?.remove();
    delete figur.dataset.flyttes;
  };
  const lytt = <T extends keyof WindowEventMap>(type: T, lytter: (e: WindowEventMap[T]) => void) =>
    window.addEventListener(type, lytter, { capture: true, signal: lyttere.signal });

  lytt('pointermove', (e) => {
    if (e.pointerId !== start.pointerId) return;
    peker = e;
    if (spoke || Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < TERSKEL) return;
    spoke = lagSpoke(figur);
    figur.dataset.flyttes = '';
    tegn();
  });
  lytt('pointerup', (e) => {
    if (e.pointerId !== start.pointerId) return;
    peker = e;
    const grense = spoke && maal();
    slutt();
    if (grense) redaktor.flyttIllustrasjon(id, grense.pos);
  });
  lytt('pointercancel', (e) => e.pointerId === start.pointerId && slutt());
  lytt('blur', (e) => e.target === window && slutt());
  lytt('keydown', (e) => {
    if (e.key !== 'Escape' || !spoke) return;
    e.preventDefault();
    e.stopPropagation();
    slutt();
  });
}

/** En liten utgave av illustrasjonen som følger pekeren. */
function lagSpoke(figur: HTMLElement): HTMLElement {
  const spoke = document.createElement('div');
  spoke.className = 'flyttespoke';
  const tegning = figur.querySelector<SVGSVGElement>('svg.tegning');
  if (tegning) {
    const { width, height } = tegning.getBoundingClientRect();
    const skala = Math.min(1, SPOKE.bredde / width, SPOKE.hoyde / height);
    const kopi = tegning.cloneNode(true) as SVGSVGElement;
    kopi.style.width = `${width * skala}px`;
    kopi.style.height = `${height * skala}px`;
    spoke.append(kopi);
  }
  document.body.append(spoke);
  return spoke;
}

function finnRulleflate(fra: HTMLElement): Element {
  for (let e = fra.parentElement; e; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight && /auto|scroll/.test(getComputedStyle(e).overflowY)) {
      return e;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}
