import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { theme } from '@ag.ds-next/react/ag-branding';
import { Core } from '@ag.ds-next/react/core';
import App from './App';

const container = document.getElementById('root');

if (!container) {
  throw new Error('Missing #root container in index.html.');
}

createRoot(container).render(
  <StrictMode>
    <Core applyReset theme={theme}>
      <App />
    </Core>
  </StrictMode>
);
