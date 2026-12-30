import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { createLocalKitchenStore } from './storage/kitchenStore';
import './fonts';
import './themes.css';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={createLocalKitchenStore(window.localStorage)} />
  </StrictMode>,
);
