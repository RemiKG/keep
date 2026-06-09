import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { StoreProvider } from './lib/store';
import { KeepDefs } from './art/Defs';
import { registerSW } from 'virtual:pwa-register';

// Keep the on-device reflex + app shell alive across reloads / offline.
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <KeepDefs />
      <App />
    </StoreProvider>
  </StrictMode>,
);
