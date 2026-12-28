import { render } from 'preact';
import './estilo.css';
import { App } from './ui/App';

render(<App />, document.getElementById('app')!);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  let mexeu = false;
  addEventListener('pointerdown', () => { mexeu = true; }, { once: true });
  // Versão nova: troca na hora se você ainda não tocou em nada; senão, na próxima abertura.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && !mexeu) location.reload(); });
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}
