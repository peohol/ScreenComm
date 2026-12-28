import { type Grense, Slippmerke } from '../redigering/slippsted';

/** Så langt pekeren må flyttes før det er et drag og ikke et klikk. */
const TERSKEL = 4;
/** Avstanden fra kanten der dokumentet begynner å rulle, og farten helt i kanten, per bilde. */
const RULLEKANT = 72;
const RULLEFART = 18;

export interface Flyttedrag {
  /** Dimmes der det står mens det flyttes. */
  element: HTMLElement;
  /** Liten utgave som følger pekeren. */
  lagSpoke: () => HTMLElement;
  /** Null når det som flyttes, ville blitt stående der det er. */
  maal: (y: number) => Grense | null;
  slipp: (grense: Grense) => void;
}

/**
 * Flytter noe til en grense i dokumentet med mus, penn eller finger. Ingenting endres før det
 * slippes, så et avbrutt drag ikke etterlater noe.
 */
export function begynnDrag(start: PointerEvent, { element, lagSpoke, maal, slipp }: Flyttedrag) {
  const merke = new Slippmerke();
  const lyttere = new AbortController();
  const rulleflate = finnRulleflate(element);
  let peker = start;
  let spoke: HTMLElement | null = null;
  let bilde = 0;

  const tegn = () => {
    bilde = requestAnimationFrame(tegn);
    if (spoke) spoke.style.translate = `${peker.clientX}px ${peker.clientY}px`;
    const { top, bottom } = rulleflate.getBoundingClientRect();
    const opp = Math.max(0, top) + RULLEKANT - peker.clientY;
    const ned = peker.clientY - Math.min(innerHeight, bottom) + RULLEKANT;
    const andel = Math.min(1, Math.max(opp, ned) / RULLEKANT);
    if (andel > 0) rulleflate.scrollBy(0, (ned > opp ? 1 : -1) * andel * RULLEFART);
    merke.vis(maal(peker.clientY));
  };
  const slutt = () => {
    lyttere.abort();
    cancelAnimationFrame(bilde);
    merke.skjul();
    spoke?.remove();
    delete element.dataset.flyttes;
  };
  const lytt = <T extends keyof WindowEventMap>(type: T, lytter: (e: WindowEventMap[T]) => void) =>
    window.addEventListener(type, lytter, { capture: true, signal: lyttere.signal });

  lytt('pointermove', (e) => {
    if (e.pointerId !== start.pointerId) return;
    peker = e;
    if (spoke || Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < TERSKEL) return;
    spoke = lagSpoke();
    spoke.classList.add('flyttespoke');
    spoke.popover = 'manual';
    document.body.append(spoke);
    // I topplaget, så den også synes over den store redigeringsflaten.
    spoke.showPopover();
    element.dataset.flyttes = '';
    tegn();
  });
  lytt('pointerup', (e) => {
    if (e.pointerId !== start.pointerId) return;
    const grense = spoke && maal(e.clientY);
    slutt();
    if (grense) slipp(grense);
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

function finnRulleflate(fra: HTMLElement): Element {
  for (let e = fra.parentElement; e; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight && /auto|scroll/.test(getComputedStyle(e).overflowY)) {
      return e;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}
