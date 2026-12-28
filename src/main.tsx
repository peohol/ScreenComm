import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design/fonter/fonter.css';
import './design/tokens.css';
import './design/ikoner/ikoner.css';
import { Lager } from './lagring/lager';
import { Okt } from './lagring/okt';
import { App } from './ui/App';
import { Feilgrense } from './ui/Feilgrense';

const rot = document.getElementById('app');
if (!rot) throw new Error('Fant ikke rotelementet');

// Stedet i dokumentet huskes av økten.
history.scrollRestoration = 'manual';
const okt = new Okt(new Lager());
okt.festTil(window);
const klar = okt.start();

createRoot(rot).render(
  <StrictMode>
    <Feilgrense okt={okt}>
      <App okt={okt} klar={klar} />
    </Feilgrense>
  </StrictMode>,
);
