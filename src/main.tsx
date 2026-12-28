import { render } from 'preact';
import './estilo.css';
import { App } from './ui/App';

// Acompanha o tamanho de texto escolhido nos Ajustes do iPhone, até onde as telas comportam.
const medida = document.createElement('i');
medida.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden;-webkit-text-size-adjust:100%';
document.body.append(medida);
const tamanho = () => document.documentElement.style.setProperty('--tamanho', `${Math.round(Math.max(1, Math.min(1.35, (parseFloat(getComputedStyle(medida).fontSize) || 17) / 17)) * 100)}%`);
if (CSS.supports('font', '-apple-system-body')) { tamanho(); document.addEventListener('visibilitychange', tamanho); }

render(<App />, document.getElementById('app')!);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  let mexeu = false;
  addEventListener('pointerdown', () => { mexeu = true; }, { once: true });
  // Versão nova: troca na hora se você ainda não tocou em nada; senão, na próxima abertura.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && !mexeu) location.reload(); });
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}
