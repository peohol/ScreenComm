import { toggleMark } from 'prosemirror-commands';
import type { EditorState } from 'prosemirror-state';
import { skjema } from '../redigering/skjema';
import type { Kommando } from './kommando';

type Flagg = 'fet' | 'kursiv' | 'gjennomstreket' | 'kode';

const merke = (navn: Flagg, felt: Pick<Kommando, 'navn' | 'ikon' | 'snarveier'>): Kommando => ({
  ...felt,
  id: navn,
  utfor: toggleMark(skjema.marks[navn]),
  erPaa: ({ selection, storedMarks, doc }: EditorState) =>
    selection.empty
      ? !!skjema.marks[navn].isInSet(storedMarks ?? selection.$from.marks())
      : doc.rangeHasMark(selection.from, selection.to, skjema.marks[navn]),
});

export const tekstkommandoer = {
  fet: merke('fet', { navn: 'Fet', ikon: 'fet', snarveier: ['Mod-b'] }),
  kursiv: merke('kursiv', { navn: 'Kursiv', ikon: 'kursiv', snarveier: ['Mod-i'] }),
} satisfies Record<string, Kommando>;
