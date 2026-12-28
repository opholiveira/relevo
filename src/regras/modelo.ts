import { fimDoMes, inicioDoMes, nomeDoMes, partes, somaMeses, type Dia } from './datas';
import { vencimentoDaCompra, type Cartao } from './fatura';
import { livreHoje } from './livre';

export type Categoria = 'Mercado' | 'Compras' | 'Restaurantes' | 'Transporte' | 'Lazer' | 'Outros';
export const CATEGORIAS: Categoria[] = ['Mercado', 'Compras', 'Restaurantes', 'Transporte', 'Lazer', 'Outros'];

/** Um lançamento. Compra parcelada vira um lançamento por parcela. */
export interface Lancamento {
  id: string;
  dia: Dia;
  /** Sempre positivo; o tipo diz se entra ou sai. */
  centavos: number;
  desc: string;
  tipo: 'gasto' | 'conta' | 'meta' | 'salario' | 'extra';
  via: 'conta' | 'cartao';
  cat: Categoria;
  parcela?: [number, number];
  /** Dia da compra, quando é parcelada. */
  compra?: Dia;
  cartao?: string;
  /** De qual cadastro veio. */
  origem?: string;
}
export interface Dados {
  inicio: Dia;
  saldoInicial: number;
  minimo: number;
  cartoes: Cartao[];
  reservaInicial: number;
  /** Valor total informado em cada dia. */
  investimentos: { dia: Dia; centavos: number }[];
  lancamentos: Lancamento[];
  /** Extras ainda não recebidos. Aparecem, mas não entram em conta nenhuma. */
  previstos: { id: string; dia: Dia; centavos: number; desc: string }[];
}
/** Movimento na conta, com sinal. A fatura é um movimento só, com as compras dentro. */
export interface Evento {
  id: string; dia: Dia; centavos: number; nome: string;
  tipo: Lancamento['tipo'] | 'fatura'; itens: Lancamento[]; cartao?: string;
}
export interface Estado {
  hoje: Dia; dados: Dados; eventos: Evento[]; inicio: Dia; fim: Dia;
  /** Saldo no fim de cada dia, de inicio a fim. */
  saldos: number[];
  livre: ReturnType<typeof livreHoje>;
}

const soma = (ls: { centavos: number }[]) => ls.reduce((s, l) => s + l.centavos, 0);
const entra = (t: Lancamento['tipo']) => t === 'salario' || t === 'extra';
export const HORIZONTE = 45;

const diaDaCompra = (l: Lancamento) => l.compra ?? l.dia;
const cartaoDe = (d: Dados, l: Lancamento) => d.cartoes.find(c => c.id === l.cartao) ?? d.cartoes[0];
/** Dia em que o dinheiro sai da conta. Sem cartão cadastrado, conta como débito, para nunca sumir. */
export function saiEm(d: Dados, l: Lancamento): Dia {
  const c = l.via === 'cartao' ? cartaoDe(d, l) : undefined;
  return c ? vencimentoDaCompra(diaDaCompra(l), c, l.parcela ? l.parcela[0] - 1 : 0) : l.dia;
}

export function montar(dados: Dados, hoje: Dia): Estado {
  const faturas = new Map<string, { dia: Dia; cartao: Cartao; itens: Lancamento[] }>();
  const todos: Evento[] = [];
  for (const l of dados.lancamentos) {
    const cartao = l.via === 'cartao' ? cartaoDe(dados, l) : undefined;
    if (cartao) {
      const v = saiEm(dados, l), k = `fatura-${cartao.id}-${v}`, f = faturas.get(k);
      if (f) f.itens.push(l); else faturas.set(k, { dia: v, cartao, itens: [l] });
    } else todos.push({ id: l.id, dia: l.dia, centavos: entra(l.tipo) ? l.centavos : -l.centavos, nome: l.desc, tipo: l.tipo, itens: [l] });
  }
  for (const [id, f] of faturas)
    todos.push({ id, dia: f.dia, centavos: -soma(f.itens), nome: dados.cartoes.length > 1 ? `Fatura ${f.cartao.nome}` : 'Fatura do cartão', tipo: 'fatura', itens: f.itens, cartao: f.cartao.id });
  // O que venceu antes do começo já está dentro do saldo inicial.
  const eventos = todos.filter(e => e.dia >= dados.inicio).sort((a, b) => a.dia - b.dia || b.centavos - a.centavos);

  const inicio = dados.inicio, fim = hoje + HORIZONTE - 1;
  const saldos: number[] = [];
  let s = dados.saldoInicial, i = 0;
  for (let d = inicio; d <= fim; d++) {
    while (i < eventos.length && eventos[i].dia <= d) s += eventos[i++].centavos;
    saldos.push(s);
  }

  // Início do dia: os gastos de hoje saem da projeção e são descontados do limite, uma vez só.
  const deHoje = dados.lancamentos.filter(l => l.dia === hoje && diaDaCompra(l) === hoje && l.tipo === 'gasto');
  const ids = new Set(deHoje.map(l => l.id));
  const projecao = eventos.filter(e => e.dia >= hoje).flatMap(e => {
    return [{ dia: e.dia, centavos: e.centavos + soma(e.itens.filter(l => ids.has(l.id))) }];
  });
  const livre = livreHoje({
    hoje, saldo: saldos[hoje - inicio - 1] ?? dados.saldoInicial, minimo: dados.minimo,
    eventos: projecao, horizonte: HORIZONTE,
    gastosHoje: deHoje.map(l => ({ dia: saiEm(dados, l), centavos: l.centavos })),
  });
  return { hoje, dados, eventos, inicio, fim, saldos, livre };
}

export const saldoEm = (e: Estado, d: Dia) => e.saldos[Math.max(0, Math.min(e.saldos.length - 1, d - e.inicio))];

/** Gastos do dia a dia, pela data da compra. Contas fixas, metas e a própria fatura ficam de fora. */
export const gastos = (e: Estado, de: Dia, ate: Dia) =>
  e.dados.lancamentos.filter(l => l.tipo === 'gasto' && l.dia >= de && l.dia <= ate);

/** Compras no cartão até o dia, com todas as parcelas que ainda não foram pagas. */
const devendo = (e: Estado, d: Dia, cartao?: string) => e.dados.lancamentos.filter(l =>
  l.via === 'cartao' && diaDaCompra(l) <= d && saiEm(e.dados, l) > d && (!cartao || cartaoDe(e.dados, l)?.id === cartao));

export function limiteDoCartao(e: Estado, id: string) {
  const usado = soma(devendo(e, e.hoje, id)), limite = e.dados.cartoes.find(c => c.id === id)?.limite ?? 0;
  return { usado, disponivel: limite - usado };
}

export interface Patrimonio { contas: number; reserva: number; investimentos: number; divida: number }
export const patrimonioEm = (e: Estado, d: Dia): Patrimonio => ({
  contas: saldoEm(e, d),
  reserva: e.dados.reservaInicial + soma(e.dados.lancamentos.filter(l => l.tipo === 'meta' && l.dia >= e.inicio && l.dia <= d)),
  investimentos: e.dados.investimentos.reduce((v, x) => (x.dia <= d && x.dia >= v.dia ? x : v), { dia: -Infinity, centavos: 0 }).centavos,
  divida: soma(devendo(e, d)),
});

/** Média do que custou viver nos últimos meses completos, até 6: contas e gastos, sem metas. null se ainda não há um mês completo. */
export function custoDeVida(e: Estado): number | null {
  const completos = meses(e).filter(m => m >= e.inicio && fimDoMes(m) < e.hoje).slice(-6);
  if (!completos.length) return null;
  const de = completos[0], ate = fimDoMes(completos[completos.length - 1]);
  return Math.round(soma(e.dados.lancamentos.filter(l => (l.tipo === 'gasto' || l.tipo === 'conta') && l.dia >= de && l.dia <= ate)) / completos.length);
}
/** Meses que a reserva cobre, com uma casa, arredondado para baixo. */
export function mesesDeReserva(e: Estado): number | null {
  const custo = custoDeVida(e);
  return custo ? Math.floor(patrimonioEm(e, e.hoje).reserva * 10 / custo) / 10 : null;
}

export const parcelaAntiga = (l: Lancamento) => !!l.parcela && l.parcela[0] > 1;

export interface Mes {
  chave: Dia; nome: string; atual: boolean; diasNoMes: number;
  /** Até que dia do mês há dados. */
  ate: number;
  entrou: number; contas: number; debito: number; cartao: number; metas: number; sobra: number;
  porDia: number[];
  /** Só o que foi comprado no dia: parcelas de compras antigas não contam. */
  comprasPorDia: number[]; lista: Lancamento[];
  categorias: Record<Categoria, number>; total: number;
  parcelas: { mes: Dia; centavos: number; itens: Lancamento[] }[];
  patrimonio: (Patrimonio & { mes: Dia })[];
}

export function meses(e: Estado): Dia[] {
  const r: Dia[] = [];
  for (let m = inicioDoMes(e.inicio); m <= e.hoje; m = somaMeses(m, 1)) r.push(m);
  return r;
}

export function resumo(e: Estado, chave: Dia): Mes {
  const fim = fimDoMes(chave), atual = fim >= e.hoje, limite = Math.min(fim, e.hoje);
  const doMes = e.eventos.filter(x => x.dia >= chave && x.dia <= fim);
  const saiu = (t: Evento['tipo']) => -soma(doMes.filter(x => x.tipo === t));
  const entrou = soma(doMes.filter(x => x.centavos > 0));
  const contas = saiu('conta'), debito = saiu('gasto'), cartao = saiu('fatura'), metas = saiu('meta');
  const lista = gastos(e, chave, limite).sort((a, b) => a.dia - b.dia);
  const porDia = Array.from({ length: partes(fim).d }, (_, i) => soma(lista.filter(l => l.dia === chave + i)));
  const categorias = Object.fromEntries(CATEGORIAS.map(c => [c, soma(lista.filter(l => l.cat === c))])) as Record<Categoria, number>;

  const comprasPorDia = porDia.map((_, i) => soma(lista.filter(l => l.dia === chave + i && !parcelaAntiga(l))));

  // Só as compras que já existiam naquele mês.
  const parcelas: Mes['parcelas'] = [];
  const parceladas = e.dados.lancamentos.filter(l => l.parcela && diaDaCompra(l) <= limite);
  for (let i = 0; i < 12; i++) {
    const m = somaMeses(chave, i), itens = parceladas.filter(l => l.dia >= m && l.dia <= fimDoMes(m));
    parcelas.push({ mes: m, centavos: soma(itens), itens });
  }
  while (parcelas.length && parcelas[parcelas.length - 1].centavos === 0) parcelas.pop();

  const todos = meses(e), k = todos.indexOf(chave);
  const patrimonio = todos.slice(0, k + 1).map(m => ({ mes: m, ...patrimonioEm(e, Math.min(fimDoMes(m), e.hoje)) }));
  return {
    chave, nome: nomeDoMes(chave), atual, diasNoMes: porDia.length, ate: partes(limite).d, entrou, contas, debito, cartao, metas,
    sobra: entrou - contas - debito - cartao - metas, porDia, comprasPorDia, lista, categorias, total: soma(lista), parcelas, patrimonio,
  };
}
