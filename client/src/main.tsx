import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './store';
import { App } from './App';
import { initTheme } from './utils/theme';
import './index.css';

initTheme();

const container = document.getElementById('root');

if (!container) {
  throw new Error('Root element #root was not found in the document');
}

createRoot(container).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);