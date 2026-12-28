import {
  fjernSideskift,
  gjeldendeSeksjon,
  liggendeArkForBildet,
  settInnSideskift,
  settRetning,
} from '../redigering/sider';
import { egetTrinn, type Kommando } from './kommando';

export const sidekommandoer = {
  sideskift: {
    id: 'sideskift',
    navn: 'Sett inn sideskift',
    ikon: 'sideskift',
    snarveier: ['Mod-Enter'],
    utfor: egetTrinn(settInnSideskift),
  },
  fjernSideskift: {
    id: 'fjern-sideskift',
    navn: 'Fjern sideskift',
    ikon: 'slett',
    utfor: egetTrinn(fjernSideskift),
  },
  staende: {
    id: 'staende',
    navn: 'Stående ark',
    ikon: 'staende',
    utfor: egetTrinn(settRetning('staende')),
    erPaa: (state) => gjeldendeSeksjon(state).retning === 'staende',
  },
  liggende: {
    id: 'liggende',
    navn: 'Liggende ark',
    ikon: 'liggende',
    utfor: egetTrinn(settRetning('liggende')),
    erPaa: (state) => gjeldendeSeksjon(state).retning === 'liggende',
  },
  liggendeArkForBildet: {
    id: 'liggende-ark-for-bildet',
    navn: 'Bildet på eget liggende ark',
    ikon: 'liggende',
    utfor: egetTrinn(liggendeArkForBildet),
  },
} satisfies Record<string, Kommando>;
