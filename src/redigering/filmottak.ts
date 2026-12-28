import type { EditorView } from 'prosemirror-view';
import { naermesteGrense, Slippmerke } from './slippsted';
import { filerIUtklipp } from './utklipp';

/**
 * Tar imot bildefiler som limes inn eller slippes hvor som helst på siden, også når markøren står
 * i et annet felt eller ingen steder. Neste skjermbilde skal aldri kreve et klikk først. Returnerer
 * en funksjon som slutter å ta imot.
 */
export function taImotFiler(
  visning: EditorView,
  settInn: (filer: File[], pos?: number) => void,
): () => void {
  const merke = new Slippmerke();
  const slutt = new AbortController();
  const lytt = <T extends keyof DocumentEventMap>(
    type: T,
    lytter: (hendelse: DocumentEventMap[T]) => void,
  ) =>
    visning.dom.ownerDocument.addEventListener(type, lytter, {
      capture: true,
      signal: slutt.signal,
    });
  /** En åpen dialog ligger foran dokumentet. */
  const sperret = () => document.querySelector(':modal') !== null;
  const harFiler = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

  lytt('paste', (e) => {
    const filer = e.clipboardData && !sperret() ? filerIUtklipp(e.clipboardData) : [];
    if (filer.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    settInn(filer);
  });
  lytt('dragover', (e) => {
    if (!harFiler(e) || !e.dataTransfer) return;
    // Uten dette åpner nettleseren filen i stedet for dokumentet.
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = sperret() ? 'none' : 'copy';
    if (!sperret()) merke.vis(naermesteGrense(visning, e.clientY));
  });
  lytt('dragleave', (e) => {
    if (!e.relatedTarget) merke.skjul();
  });
  lytt('drop', (e) => {
    merke.skjul();
    if (!harFiler(e) || !e.dataTransfer) return;
    e.preventDefault();
    e.stopPropagation();
    const filer = [...e.dataTransfer.files];
    if (filer.length > 0 && !sperret()) settInn(filer, naermesteGrense(visning, e.clientY)?.pos);
  });
  return () => {
    merke.skjul();
    slutt.abort();
  };
}
