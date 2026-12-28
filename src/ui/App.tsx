import type { Okt } from '../lagring/okt';
import { useHandlinger } from './dokumenter/bruk';
import { Dokumentlinje } from './dokumenter/Dokumentlinje';
import { Varsel } from './dokumenter/Varsel';

export function App({ okt }: { okt: Okt }) {
  const handlinger = useHandlinger(okt);
  return (
    <>
      <header className="verktoylinje">
        <Dokumentlinje okt={okt} handlinger={handlinger} />
      </header>
      <Varsel okt={okt} handlinger={handlinger} />
      <main>
        <h1>ScreenComm</h1>
      </main>
    </>
  );
}
