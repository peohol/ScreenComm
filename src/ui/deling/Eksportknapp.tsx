import { useEffect, useState } from 'react';
import type { Dokument } from '../../dokument/skjema';
import type { Tekstmaaler } from '../../gjengivelse/tekstmaal';
import { Knapp } from '../Knapp';
import { Eksportvindu } from './Eksportvindu';
import { pdf } from './formater';

export interface Delingskilde {
  /** Dokumentet slik det er akkurat nå, også det som ikke er lagret. */
  dokument: () => Dokument;
  hentOriginal: (bildeId: string) => Promise<Blob>;
  maaler: Tekstmaaler;
  /** Illustrasjonen brukeren holder på med. Den foreslås når ett bilde skal deles. */
  valgtIllustrasjon?: () => string | null;
}

/** Den ene veien til alle formatene et dokument kan deles i. */
export function Eksportknapp(kilde: Delingskilde) {
  const [aapen, settAapen] = useState(false);
  useEffect(() => pdf.forbered(), []);
  return (
    <>
      <Knapp
        navn="Eksporter"
        ikon="eksporter"
        className="bred eksporter"
        vedKlikk={() => settAapen(true)}
      >
        <span>Eksporter</span>
      </Knapp>
      {aapen && <Eksportvindu {...kilde} lukk={() => settAapen(false)} />}
    </>
  );
}
