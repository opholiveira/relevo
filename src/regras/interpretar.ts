import { noMes, partes, type Dia } from './datas';
import { lerValor } from './dinheiro';
import type { Categoria } from './modelo';

export interface Lido {
  centavos: number; desc: string; cat: Categoria; via: 'conta' | 'cartao';
  /** Qual cartão, quando há mais de um. */ cartao?: string;
  dia: Dia; vezes: number; tipo: 'gasto' | 'extra';
  /** Entrada que ainda não chegou. */
  previsto: boolean;
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const PALAVRAS: [Categoria, RegExp][] = [
  ['Compras', /\bmercado ?(livre|pago)|mercadolivre|\b(amazon|shopee|shein|aliexpress|magalu|magazine luiza|renner|riachuelo|c&a|americanas|casas bahia|decathlon|centauro|leroy|kabum)/],
  ['Mercado', /\b(mercado|supermercado|supermercados|supermerc|mercearia|feira|hortifruti|acougue|sacolao|atacadao|atacadista|assai|carrefour|pao de acucar|zaffari|condor|angeloni|giassi|komprao|bistek)\b/],
  ['Restaurantes', /\b(restaurante|almoco|jantar|lanche|padaria|panificadora|confeitaria|cafeteria|cafe|ifood|ifd|rappi|lanchonete|churrascaria|pizzaria|sorveteria|burger|mcdonalds|pizza|hamburguer|bar|cerveja|marmita)\b/],
  ['Transporte', /\b(uber|99app|99 ?pop|99|taxi|ipiranga|shell|sem parar|onibus|metro|gasolina|posto|combustivel|estacionamento|pedagio|oficina)\b/],
  ['Lazer', /\b(cinema|show|streaming|netflix|spotify|disney|hbo|prime video|youtube|ingresso|steam|jogo|viagem|livro|teatro)\b/],
  ['Compras', /\b(tenis|roupa|camisa|calca|sapato|notebook|celular|fone|presente|loja|monitor)\b/],
];
export function categoriaDe(texto: string): Categoria {
  const t = semAcento(texto);
  return PALAVRAS.find(([, r]) => r.test(t))?.[0] ?? 'Outros';
}

/** O que a pessoa já corrigiu, pela descrição sem acento. */
export type Aprendido = Record<string, { cat?: Categoria; via?: Lido['via']; /** Conta ou salário que tem este nome no extrato. */ regra?: string }>;
export const chaveDe = (desc: string) => semAcento(desc).trim().replace(/\s+/g, ' ');

export function lembrar(a: Aprendido, desc: string) {
  const t = chaveDe(desc);
  if (Object.hasOwn(a, t)) return a[t];
  // "Padaria" corrigida vale também para "padaria da esquina".
  const k = Object.keys(a).filter(x => ` ${t} `.includes(` ${x} `)).sort((x, y) => y.length - x.length)[0];
  return k ? a[k] : undefined;
}
/** Guarda só o que a pessoa mudou em relação ao que o app tinha entendido. */
export function aprender(a: Aprendido, antes: Pick<Lido, 'cat' | 'via'>, agora: Pick<Lido, 'desc' | 'cat' | 'via'>): Aprendido {
  const k = chaveDe(agora.desc);
  if (!k || k === 'gasto' || (antes.cat === agora.cat && antes.via === agora.via)) return a;
  return { ...a, [k]: { ...a[k], ...(antes.cat !== agora.cat ? { cat: agora.cat } : {}), ...(antes.via !== agora.via ? { via: agora.via } : {}) } };
}

/** O que já aconteceu fica no passado, o que vai chegar fica no futuro, e um gasto fica na data mais próxima: no dia 28, "aluguel dia 30" é depois de amanhã. */
type Sentido = 'passado' | 'futuro' | 'perto';
const maisPerto = (a: Dia, b: Dia, hoje: Dia) => b - hoje < hoje - a ? b : a;
function diaDoMes(n: number, hoje: Dia, s: Sentido): Dia {
  const p = partes(hoje), d = noMes(p.a, p.m, n);
  if (s === 'perto') return maisPerto(diaDoMes(n, hoje, 'passado'), diaDoMes(n, hoje, 'futuro'), hoje);
  return s === 'futuro' ? (d >= hoje ? d : noMes(p.a, p.m + 1, n)) : d <= hoje ? d : noMes(p.a, p.m - 1, n);
}
function diaEMes(d: number, m: number, hoje: Dia, s: Sentido): Dia | null {
  if (d < 1 || d > 31 || m < 1 || m > 12) return null;
  const a = partes(hoje).a, x = noMes(a, m, d);
  if (s === 'perto') return maisPerto(diaEMes(d, m, hoje, 'passado')!, diaEMes(d, m, hoje, 'futuro')!, hoje);
  return s === 'futuro' ? (x >= hoje ? x : noMes(a + 1, m, d)) : x <= hoje ? x : noMes(a - 1, m, d);
}

/** Entende o texto no próprio aparelho. Sem valor claro, devolve null. */
export function interpretar(texto: string, hoje: Dia, aprendido: Aprendido = {}, cartoes: { id: string; nome: string }[] = []): Lido | null {
  let cartao: string | undefined, vezes = 1, dia = hoje, via: Lido['via'] | null = null, centavos = 0;
  const ps = texto.trim().split(/\s+/), ts = ps.map(semAcento), resto: string[] = [];
  const previsto = ts.some(t => t === 'receber' || t === 'recebo'), tipo: Lido['tipo'] = previsto || ts.some(t => /^(recebi|ganhei)$/.test(t)) ? 'extra' : 'gasto';
  const sentido: Sentido = previsto ? 'futuro' : tipo === 'extra' ? 'passado' : 'perto';
  const ehValor = (t: string) => !/^[-−]/.test(t) && !!lerValor(t);
  // "tênis 600 nubank": o nome de um cartão cadastrado diz por onde foi pago.
  const nomes = cartoes.map(c => ({ id: c.id, ts: semAcento(c.nome.trim()).split(/\s+/).filter(Boolean) })).filter(c => c.ts.length).sort((a, b) => b.ts.length - a.ts.length);
  for (let i = 0; i < ps.length; i++) {
    const t = ts[i], nome = cartao === undefined && tipo === 'gasto' ? nomes.find(c => c.ts.every((x, k) => ts[i + k] === x)) : undefined;
    if (nome) { cartao = nome.id; via = 'cartao'; i += nome.ts.length - 1; continue; }
    let m: RegExpMatchArray | null, d: Dia | null;
    if ((m = t.match(/^(\d{1,2})x$/)) && +m[1] >= 1) vezes = +m[1];
    else if (t === 'r$' || t === 'reais' || t === 'real') continue;
    else if (t === 'dia' && /^\d{1,2}$/.test(ts[i + 1] ?? '') && +ts[i + 1] >= 1 && +ts[i + 1] <= 31) dia = diaDoMes(+ts[++i], hoje, sentido);
    else if ((m = t.match(/^(\d{1,2})\/(\d{1,2})$/)) && (d = diaEMes(+m[1], +m[2], hoje, sentido)) !== null) dia = d;
    // "99 23,90": o 99 é o aplicativo, não o valor.
    else if (t === '99' && !centavos && ts.slice(i + 1).some((x, k) => ehValor(x) && ts[i + k] !== 'dia')) resto.push(ps[i]);
    else if (!centavos && ehValor(t)) centavos = lerValor(t)!;
    else if (/^(debito|pix|dinheiro)$/.test(t)) via = 'conta';
    else if (/^(cartao|credito)$/.test(t)) via = 'cartao';
    else if (t === 'hoje') dia = hoje;
    else if (t === 'ontem') dia = hoje - 1;
    else if (t === 'anteontem') dia = hoje - 2;
    else if (t === 'amanha') dia = hoje + 1;
    else if (/^(recebi|ganhei|receber|recebo)$/.test(t) || (t === 'vou' && previsto)) continue;
    else if (t) resto.push(ps[i]);
  }
  if (!centavos) return null;
  const frase = resto.join(' ').replace(/^((no|na|de|do|da|com|em)\s+)+/i, '').replace(/\s+(no|na|de|do|da|com|em)$/i, '');
  const desc = frase ? frase[0].toUpperCase() + frase.slice(1) : tipo === 'extra' ? 'Entrada extra' : 'Gasto';
  if (tipo === 'extra') return { centavos, desc, cat: 'Outros', via: 'conta', dia, vezes: 1, tipo, previsto: previsto || dia > hoje };
  const sei = lembrar(aprendido, desc);
  return { centavos, desc, cat: sei?.cat ?? categoriaDe(frase), via: via ?? (vezes > 1 ? 'cartao' : sei?.via ?? 'conta'), dia, vezes, tipo, previsto: false, ...(cartao ? { cartao } : {}) };
}
