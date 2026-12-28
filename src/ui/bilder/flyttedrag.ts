import { finnIllustrasjon } from '../../redigering/historikk';
import type { Redaktor } from '../../redigering/redaktor';
import { naermesteGrense } from '../../redigering/slippsted';
import { begynnDrag } from '../dra';

const SPOKE = { bredde: 180, hoyde: 140 };

/** Flytter hele illustrasjonen til en grense mellom to blokker. */
export function begynnFlytting(redaktor: Redaktor, id: string, start: PointerEvent) {
  const { visning } = redaktor;
  const figur = start.target instanceof Element && start.target.closest('figure');
  if (!visning || !figur) return;
  begynnDrag(start, {
    element: figur,
    lagSpoke: () => lagSpoke(figur),
    maal: (y) => {
      const fra = finnIllustrasjon(redaktor.tilstand, id)?.pos;
      const grense = naermesteGrense(visning, y);
      return fra === undefined || grense?.pos === fra || grense?.pos === fra + 1 ? null : grense;
    },
    slipp: ({ pos }) => redaktor.flyttIllustrasjon(id, pos),
  });
}

/** En liten utgave av illustrasjonen. */
function lagSpoke(figur: HTMLElement): HTMLElement {
  const spoke = document.createElement('div');
  const tegning = figur.querySelector<SVGSVGElement>('svg.tegning');
  if (tegning) {
    const { width, height } = tegning.getBoundingClientRect();
    const skala = Math.min(1, SPOKE.bredde / width, SPOKE.hoyde / height);
    const kopi = tegning.cloneNode(true) as SVGSVGElement;
    kopi.style.width = `${width * skala}px`;
    kopi.style.height = `${height * skala}px`;
    spoke.append(kopi);
  }
  return spoke;
}
