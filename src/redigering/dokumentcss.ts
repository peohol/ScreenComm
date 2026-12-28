import { ark, liste, type Tekststil, tekstfarge, tekststiler } from '../design/dokumentstil';
import { skriftstabel } from '../gjengivelse/fonter';
import { TABULATOR } from '../gjengivelse/linjer';
import { arkmaal, KODESTORRELSE, MARKORRADIUS } from '../gjengivelse/ombryting';

const STAENDE = arkmaal('staende').flate.bredde;
const LIGGENDE = arkmaal('liggende').flate.bredde;

const regel = (velger: string, felt: Record<string, string | number>) =>
  `${velger}{${Object.entries(felt)
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`;

const skriftCss = (s: Tekststil) => ({
  'font-family': skriftstabel(s.familie),
  'font-weight': s.vekt,
  'font-size': `${s.storrelse}pt`,
  'line-height': s.linjehoyde,
  'letter-spacing': `${s.sperring}em`,
  'tab-size': `${TABULATOR}em`,
});

/** Bredden til teksten, eller plassen skjermen har i sammenhengende visning. */
const plass = (bredde: number) => `min(${bredde}pt, var(--plass, ${bredde}pt))`;
const IARK = '[data-modus="ark"]';
const ISKRIVING = '[data-modus="skriving"]';

const avsnitt = (s: Tekststil) => ({
  ...skriftCss(s),
  margin: `${s.luftFor}pt 0 ${s.luftEtter}pt`,
});

/** Stilarket til redigeringsflaten, laget av de samme verdiene som ombrytingen måler med. */
export const dokumentcss = [
  regel('.dokument', {
    color: tekstfarge,
    'white-space': 'pre-wrap',
    'overflow-wrap': 'break-word',
    hyphens: 'none',
    // Må stemme med SKRIFTTREKK og målingen i Tekstmaaler.
    'font-variant-ligatures': 'none',
    'font-kerning': 'normal',
    'text-rendering': 'geometricPrecision',
    'text-size-adjust': 'none',
    outline: 'none',
  }),
  regel('.dokument p', avsnitt(tekststiler.brodtekst)),
  regel('.dokument h1', avsnitt(tekststiler.overskrift1)),
  regel('.dokument h2', avsnitt(tekststiler.overskrift2)),
  regel('.dokument h3', avsnitt(tekststiler.overskrift3)),
  regel('.dokument pre', { ...avsnitt(tekststiler.kode), 'white-space': 'pre-wrap' }),
  // Innskutt kode skal ikke gjøre linjen høyere.
  regel('.dokument code', {
    'font-family': skriftstabel(tekststiler.kode.familie),
    'font-size': `${KODESTORRELSE}em`,
    'line-height': 0,
  }),
  regel('.dokument pre code', { 'font-size': '1em' }),
  regel('.dokument strong', { 'font-weight': 700 }),
  regel('.dokument mark', { color: 'inherit' }),
  ...Array.from({ length: 9 }, (_, niva) =>
    regel(`.dokument p[data-niva="${niva}"]`, {
      'padding-left': `${(niva + 1) * liste.innrykk}pt`,
    }),
  ),
  regel('.dokument p[data-liste]', { position: 'relative' }),
  regel('.dokument p[data-liste]:has(+ p[data-liste])', {
    'margin-bottom': `${liste.luftMellom}pt`,
  }),
  regel('.dokument p[data-liste]::before', {
    content: 'attr(data-merke)',
    position: 'absolute',
    'margin-left': '-5pt',
    translate: '-100%',
  }),
  regel('.dokument p[data-liste="punkt"]::before', { content: '"•"' }),
  regel('.dokument figure', { margin: `${ark.luftRundtIllustrasjon}pt 0` }),
  regel('.dokument svg.tegning', { display: 'block' }),
  regel('.dokument figcaption', {
    ...skriftCss(tekststiler.bildetekst),
    padding: `${tekststiler.bildetekst.luftFor}pt 0 ${tekststiler.bildetekst.luftEtter}pt`,
  }),
  regel('.dokument .kommentarer', { 'list-style': 'none', margin: 0, padding: 0 }),
  regel('.dokument .kommentarer li', {
    ...skriftCss(tekststiler.kommentar),
    position: 'relative',
    padding: `0 0 ${tekststiler.kommentar.luftEtter}pt ${liste.innrykk}pt`,
  }),
  // Luften etter den siste kommentaren på et ark regnes ikke med i høyden.
  regel('.dokument .kommentarer li:last-child', { 'padding-bottom': 0 }),
  regel(`${IARK} .dokument .kommentarer li:has(+ li > :first-child > .arkskille)`, {
    'padding-bottom': 0,
  }),
  regel('.dokument .kommentarer .arkskille, .dokument .kommentarer figcaption', {
    'margin-left': `-${liste.innrykk}pt`,
  }),
  regel(`${IARK} .dokument .arkskille + figcaption`, { 'padding-top': 0 }),
  regel('.dokument .nummer', {
    position: 'absolute',
    left: 0,
    width: `${2 * MARKORRADIUS}pt`,
    height: `${2 * MARKORRADIUS}pt`,
    font: 'inherit',
    'margin-top': `calc(${tekststiler.kommentar.linjehoyde / 2}em - ${MARKORRADIUS}pt)`,
  }),
  // En lang kommentar deles mellom arkene uten å dele teksten: den flyter forbi skillet, som ligger
  // under så mange linjer som ombrytingen fant plass til.
  regel('.dokument :is(.linjer, .fortsettelse)', { float: 'left', clear: 'left' }),
  regel('.dokument .linjer', {
    height: `calc(var(--linjer) * ${tekststiler.kommentar.linjehoyde}em)`,
  }),
  regel('.dokument .fortsettelse', { width: '100%' }),
  // Liggende ark er bredere enn stående og ligger midtstilt over og under dem.
  regel('.dokument', { width: plass(STAENDE) }),
  regel('.dokument [data-retning="liggende"]', {
    width: plass(LIGGENDE),
    'margin-left': `calc((${plass(STAENDE)} - ${plass(LIGGENDE)}) / 2)`,
  }),
  // Margene rundt et sideskift skal ikke legges til høyden ombrytingen har regnet ut.
  regel('.dokument .arkskille', { display: 'block', 'user-select': 'none' }),
  regel(`${IARK} .dokument > :is(:has(+ .arkskille), :has(+ hr + .arkskille))`, {
    'margin-bottom': 0,
  }),
  // Uten ark finnes det ingen skiller, og bildene følger bredden på skjermen.
  regel(`${ISKRIVING} .dokument :is(.arkskille, .linjer, li .arkskille + figcaption)`, {
    display: 'none',
  }),
  // Som brødteksten, så iOS ikke zoomer inn på siden når man begynner å skrive.
  regel(`${ISKRIVING}[data-smal] .dokument .kommentarer li`, {
    'font-size': `${tekststiler.brodtekst.storrelse}pt`,
  }),
  regel(`${ISKRIVING} .dokument svg.tegning`, {
    'max-width': '100%',
    height: 'auto !important',
  }),
  regel('.dokument hr', { height: 0, margin: 0, border: 0 }),
  regel(`${IARK} .dokument > .arkskille + *`, { 'margin-top': 0 }),
  regel('.dokument > :first-child', { 'margin-top': 0 }),
].join('\n');
