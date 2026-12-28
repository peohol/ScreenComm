import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../design/fonter/fonter.css';
import '../design/tokens.css';
import '../design/ikoner/ikoner.css';
import '../ui/app.css';
import { farger } from '../design/dokumentstil';
import { Fargerad } from '../ui/Fargerad';
import { Menyknapp } from '../ui/Meny';
import { Verktoytips } from '../ui/Verktoytips';

/** Prøvebenk for menyene, uten resten av appen. */
export function visMeny() {
  const sted = document.createElement('div');
  document.body.replaceChildren(sted);
  createRoot(sted).render(<Benk />);
}

function Benk() {
  const [valgt, velg] = useState('');
  const valg = (navn: string, ikon: string) => ({
    id: ikon,
    navn,
    ikon,
    paa: valgt === navn,
    velg: () => velg(navn),
  });
  return (
    <>
      <div className="verktoylinje">
        <Menyknapp
          navn="Stil"
          ikon="brodtekst"
          snarvei="Mod-b"
          grupper={() => [
            [
              valg('Brødtekst', 'brodtekst'),
              { ...valg('Overskrift', 'overskrift-1'), skriv: '# ' },
            ],
            [
              {
                id: 'slett',
                navn: 'Slett',
                ikon: 'slett',
                fare: true,
                av: true,
                velg: () => velg('Slettet'),
              },
            ],
            <Fargerad
              key="farge"
              iMeny
              navn="Farge"
              farger={farger.slice(0, 3)}
              valgt={null}
              uten="Vanlig"
              velg={() => velg('farge')}
            />,
          ]}
        />
      </div>
      <textarea aria-label="Dokument" />
      <output>{valgt}</output>
      <Verktoytips />
    </>
  );
}
