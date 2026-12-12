import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { watchForErrors } from './services/errorReporting';
import { startSplash } from './services/splash';
import './index.css';

watchForErrors();
startSplash();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
