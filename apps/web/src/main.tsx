import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { director, useDirector } from './director/director';
import './styles.css';

// dev only: lets browser checks drive the table (`__evo.director.send(...)`)
if (import.meta.env.DEV) Object.assign(window, { __evo: { director, useDirector } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
