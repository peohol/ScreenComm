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
  regel('.dokument .kommentarer li:is(:last-child, :has(+ li > .arkskille))', {
    'padding-bottom': 0,
  }),
  regel('.dokument .kommentarer .arkskille, .dokument .kommentarer figcaption', {
    'margin-left': `-${liste.innrykk}pt`,
  }),
  regel('.dokument .arkskille + figcaption', { 'padding-top': 0 }),
  regel('.dokument .nummer', {
    position: 'absolute',
    left: 0,
    width: `${2 * MARKORRADIUS}pt`,
    height: `${2 * MARKORRADIUS}pt`,
    'margin-top': `${(tekststiler.kommentar.storrelse * tekststiler.kommentar.linjehoyde) / 2 - MARKORRADIUS}pt`,
    'border-radius': '50%',
    color: '#fff',
    font: `${tekststiler.markor.vekt} ${MARKORRADIUS * 1.2}pt/${2 * MARKORRADIUS}pt "${tekststiler.markor.familie}"`,
    'text-align': 'center',
  }),
  // Liggende ark er bredere enn stående og ligger midtstilt over og under dem.
  regel('.dokument', { width: `${STAENDE}pt` }),
  regel('.dokument [data-retning="liggende"]', {
    width: `${LIGGENDE}pt`,
    'margin-left': `${(STAENDE - LIGGENDE) / 2}pt`,
  }),
  // Margene rundt et sideskift skal ikke legges til høyden ombrytingen har regnet ut.
  regel('.dokument .arkskille', { display: 'block', 'user-select': 'none' }),
  regel('.dokument > :has(+ .arkskille), .dokument > :has(+ hr + .arkskille)', {
    'margin-bottom': 0,
  }),
  regel('.dokument hr', { height: 0, margin: 0, border: 0 }),
  regel('.dokument > .arkskille + *', { 'margin-top': 0 }),
  regel('.dokument > :first-child', { 'margin-top': 0 }),
].join('\n');
