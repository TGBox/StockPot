import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { createLocalFoodRepository } from './storage/foodRepository';
import './fonts';
import './themes.css';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App repository={createLocalFoodRepository(window.localStorage)} />
  </StrictMode>,
);
