import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design/fonter/fonter.css';
import './design/tokens.css';
import './design/ikoner/ikoner.css';
import { App } from './ui/App';

const rot = document.getElementById('app');
if (!rot) throw new Error('Fant ikke rotelementet');

createRoot(rot).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
