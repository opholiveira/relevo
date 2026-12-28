import type { Dia } from './datas';
import type { Categoria } from './modelo';

export interface Lido {
  centavos: number; desc: string; cat: Categoria; via: 'conta' | 'cartao';
  dia: Dia; vezes: number; tipo: 'gasto' | 'extra';
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const PALAVRAS: [Categoria, RegExp][] = [
  ['Mercado', /\b(mercado|supermercado|feira|hortifruti|acougue|sacolao)\b/],
  ['Restaurantes', /\b(restaurante|almoco|jantar|lanche|padaria|cafe|ifood|pizza|hamburguer|bar|cerveja|marmita)\b/],
  ['Transporte', /\b(uber|99|taxi|onibus|metro|gasolina|posto|combustivel|estacionamento|pedagio|oficina)\b/],
  ['Lazer', /\b(cinema|show|streaming|netflix|spotify|jogo|viagem|livro|teatro)\b/],
  ['Compras', /\b(tenis|roupa|camisa|calca|sapato|notebook|celular|fone|presente|loja|monitor)\b/],
];
export function categoriaDe(texto: string): Categoria {
  const t = semAcento(texto);
  return PALAVRAS.find(([, r]) => r.test(t))?.[0] ?? 'Outros';
}

/** Entende o texto no próprio aparelho. Sem valor claro, devolve null. */
export function interpretar(texto: string, hoje: Dia): Lido | null {
  let vezes = 1, dia = hoje, via: Lido['via'] | null = null, tipo: Lido['tipo'] = 'gasto', centavos = 0;
  const resto: string[] = [];
  for (const p of texto.trim().split(/\s+/)) {
    const t = semAcento(p);
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^(\d{1,2})x$/)) && +m[1] >= 1) vezes = +m[1];
    else if (t === 'r$' || t === 'reais') continue;
    else if (!centavos && (m = t.match(/^(?:r\$)?((?:\d{1,3}(?:\.\d{3})+|\d+))(?:,(\d{1,2}))?$/)))
      centavos = +m[1].replace(/\./g, '') * 100 + +(m[2] ?? '0').padEnd(2, '0');
    else if (/^(debito|pix|dinheiro)$/.test(t)) via = 'conta';
    else if (/^(cartao|credito)$/.test(t)) via = 'cartao';
    else if (t === 'hoje') dia = hoje;
    else if (t === 'ontem') dia = hoje - 1;
    else if (t === 'anteontem') dia = hoje - 2;
    else if (/^(recebi|ganhei)$/.test(t)) tipo = 'extra';
    else if (p) resto.push(p);
  }
  if (!centavos) return null;
  const frase = resto.join(' ').replace(/^(no|na|de|do|da|com|em)\s+/i, '');
  const desc = frase ? frase[0].toUpperCase() + frase.slice(1) : tipo === 'extra' ? 'Entrada extra' : 'Gasto';
  if (tipo === 'extra') return { centavos, desc, cat: 'Outros', via: 'conta', dia, vezes: 1, tipo };
  return { centavos, desc, cat: categoriaDe(frase), via: via ?? (vezes > 1 ? 'cartao' : 'conta'), dia, vezes, tipo };
}
