import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import * as engine from '@evo/engine';
import * as protocol from '@evo/protocol';
import * as bots from '@evo/bots';
import { director, useDirector } from './director/director';
import { localSource } from './source/local';
import './styles.css';

// dev only: lets browser checks drive the table (`__evo.director.send(...)`)
if (import.meta.env.DEV) Object.assign(window, { __evo: { director, useDirector, engine, protocol, bots, localSource } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
