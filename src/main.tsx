import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {StartupErrorBoundary} from './StartupErrorBoundary';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('OSTEORIG startup failed: the #root element is missing from index.html.');
}

window.addEventListener('error', (event) => {
  console.error('OSTEORIG runtime error:', event.error || event.message);
  let panel = document.getElementById('osteorig-runtime-error');
  if (!panel) {
    panel = document.createElement('pre');
    panel.id = 'osteorig-runtime-error';
    panel.style.cssText = 'position:fixed;z-index:99999;left:12px;right:12px;bottom:12px;max-height:40vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;border:1px solid #7f1d1d;border-radius:8px;background:#1f1115;color:#fecaca;font:12px/1.5 monospace';
    document.body.appendChild(panel);
  }
  panel.textContent = 'OSTEORIG runtime error: ' + (event.error?.stack || event.message || 'Unknown browser error');
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('OSTEORIG unhandled promise rejection:', event.reason);
  let panel = document.getElementById('osteorig-runtime-error');
  if (!panel) {
    panel = document.createElement('pre');
    panel.id = 'osteorig-runtime-error';
    panel.style.cssText = 'position:fixed;z-index:99999;left:12px;right:12px;bottom:12px;max-height:40vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:14px;border:1px solid #7f1d1d;border-radius:8px;background:#1f1115;color:#fecaca;font:12px/1.5 monospace';
    document.body.appendChild(panel);
  }
  panel.textContent = 'OSTEORIG promise error: ' + String(event.reason);
});

createRoot(rootElement).render(
  <StartupErrorBoundary>
    <App />
  </StartupErrorBoundary>
);
