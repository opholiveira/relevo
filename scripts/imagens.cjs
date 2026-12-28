// Desenha o icone e a tela de abertura. Uso: node scripts/imagens.cjs (precisa do Playwright instalado)
const { chromium } = require('playwright');
const marca = s => `<svg width="${s}" height="${s}" viewBox="0 0 512 512"><defs><linearGradient id="a" x1="0" x2="1"><stop offset="0" stop-color="#4C7DFF"/><stop offset=".55" stop-color="#8A5CFF"/><stop offset="1" stop-color="#A9E4FF"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#7A62FF" stop-opacity=".75"/><stop offset="1" stop-color="#3F5BFF" stop-opacity=".05"/></linearGradient></defs>`;
const curva = 'M-20 236H96C150 236 146 340 200 340H262C330 340 320 150 392 150H540';
const icone = s => `${marca(s)}<rect width="512" height="512" fill="#0E1024"/><path d="${curva}V512H-20Z" fill="url(#b)"/><path d="${curva}" fill="none" stroke="url(#a)" stroke-width="34"/><circle cx="392" cy="150" r="45" fill="#fff"/><circle cx="392" cy="150" r="19" fill="#4C6FFF"/></svg>`;
const abertura = `<div style="width:1170px;height:2532px;background:radial-gradient(1260px 900px at 85% -4%,#2A2C78 0,transparent 70%),linear-gradient(#0E1024,#090A18);display:grid;place-items:center">${marca(420)}<path d="M40 236H96C150 236 146 340 200 340H262C330 340 320 150 392 150" fill="none" stroke="url(#a)" stroke-width="30" stroke-linecap="round"/><circle cx="392" cy="150" r="42" fill="#fff"/><circle cx="392" cy="150" r="18" fill="#4C6FFF"/></svg></div>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const foto = async (html, w, h, nome) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<style>body{margin:0}svg{display:block}</style>${html}`); await p.screenshot({ path: `public/${nome}.png` }); };
  for (const s of [180, 192, 512]) await foto(icone(s), s, s, `icone-${s}`);
  await foto(abertura, 1170, 2532, 'abertura-1170x2532');
  await b.close();
})();
