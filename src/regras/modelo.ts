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
}
export interface Dados {
  inicio: Dia;
  saldoInicial: number;
  minimo: number;
  cartao: Cartao;
  reservaInicial: number;
  /** Valor dos investimentos no fim de cada mês, do primeiro ao atual. */
  investimentos: number[];
  lancamentos: Lancamento[];
}
/** Movimento na conta, com sinal. A fatura é um movimento só, com as compras dentro. */
export interface Evento {
  id: string; dia: Dia; centavos: number; nome: string;
  tipo: Lancamento['tipo'] | 'fatura'; itens: Lancamento[];
}
export interface Estado {
  hoje: Dia; dados: Dados; eventos: Evento[]; inicio: Dia; fim: Dia;
  /** Saldo no fim de cada dia, de inicio a fim. */
  saldos: number[];
  livre: ReturnType<typeof livreHoje>;
}

const entra = (t: Lancamento['tipo']) => t === 'salario' || t === 'extra';
export const HORIZONTE = 45;

export function montar(dados: Dados, hoje: Dia): Estado {
  const faturas = new Map<Dia, Lancamento[]>();
  const eventos: Evento[] = [];
  for (const l of dados.lancamentos) {
    if (l.via === 'cartao') {
      const v = vencimentoDaCompra(l.dia, dados.cartao);
      faturas.set(v, [...(faturas.get(v) ?? []), l]);
    } else eventos.push({ id: l.id, dia: l.dia, centavos: entra(l.tipo) ? l.centavos : -l.centavos, nome: l.desc, tipo: l.tipo, itens: [l] });
  }
  for (const [d, itens] of faturas)
    eventos.push({ id: `fatura-${d}`, dia: d, centavos: -itens.reduce((s, l) => s + l.centavos, 0), nome: 'Fatura do cartão', tipo: 'fatura', itens });
  eventos.sort((a, b) => a.dia - b.dia || b.centavos - a.centavos);

  const inicio = dados.inicio, fim = hoje + HORIZONTE - 1;
  const saldos: number[] = [];
  let s = dados.saldoInicial, i = 0;
  for (let d = inicio; d <= fim; d++) {
    while (i < eventos.length && eventos[i].dia <= d) s += eventos[i++].centavos;
    saldos.push(s);
  }

  // Início do dia: os gastos de hoje saem da projeção e são descontados do limite, uma vez só.
  const deHoje = dados.lancamentos.filter(l => l.dia === hoje && l.tipo === 'gasto');
  const ids = new Set(deHoje.map(l => l.id));
  const projecao = eventos.filter(e => e.dia >= hoje).flatMap(e => {
    if (e.tipo === 'gasto' && e.dia === hoje) return [];
    const jaDescontado = e.tipo === 'fatura' ? e.itens.filter(l => ids.has(l.id)).reduce((t, l) => t + l.centavos, 0) : 0;
    return [{ dia: e.dia, centavos: e.centavos + jaDescontado }];
  });
  const livre = livreHoje({
    hoje, saldo: saldos[hoje - inicio - 1] ?? dados.saldoInicial, minimo: dados.minimo,
    eventos: projecao, horizonte: HORIZONTE,
    gastosHoje: deHoje.map(l => ({ dia: l.via === 'cartao' ? vencimentoDaCompra(l.dia, dados.cartao) : l.dia, centavos: l.centavos })),
  });
  return { hoje, dados, eventos, inicio, fim, saldos, livre };
}

export const saldoEm = (e: Estado, d: Dia) => e.saldos[Math.max(0, Math.min(e.saldos.length - 1, d - e.inicio))];

/** Gastos do dia a dia, pela data da compra. Contas fixas, metas e a própria fatura ficam de fora. */
export const gastos = (e: Estado, de: Dia, ate: Dia) =>
  e.dados.lancamentos.filter(l => l.tipo === 'gasto' && l.dia >= de && l.dia <= ate);

const soma = (ls: { centavos: number }[]) => ls.reduce((s, l) => s + l.centavos, 0);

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
  patrimonio: { mes: Dia; contas: number; reserva: number; investimentos: number; divida: number }[];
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
  const parceladas = e.dados.lancamentos.filter(l => l.parcela && somaMeses(l.dia, 1 - l.parcela[0]) <= limite);
  for (let i = 0; i < 12; i++) {
    const m = somaMeses(chave, i), itens = parceladas.filter(l => l.dia >= m && l.dia <= fimDoMes(m));
    parcelas.push({ mes: m, centavos: soma(itens), itens });
  }
  while (parcelas.length && parcelas[parcelas.length - 1].centavos === 0) parcelas.pop();

  const todos = meses(e), k = todos.indexOf(chave);
  const patrimonio = todos.slice(0, k + 1).map((m, i) => {
    const d = Math.min(fimDoMes(m), e.hoje);
    return {
      mes: m, contas: saldoEm(e, d),
      reserva: e.dados.reservaInicial + soma(e.dados.lancamentos.filter(l => l.tipo === 'meta' && l.dia <= d)),
      investimentos: e.dados.investimentos[i] ?? 0,
      divida: soma(e.dados.lancamentos.filter(l => l.via === 'cartao' && l.dia <= d && vencimentoDaCompra(l.dia, e.dados.cartao) > d)),
    };
  });
  return {
    chave, nome: nomeDoMes(chave), atual, diasNoMes: porDia.length, ate: partes(limite).d, entrou, contas, debito, cartao, metas,
    sobra: entrou - contas - debito - cartao - metas, porDia, comprasPorDia, lista, categorias, total: soma(lista), parcelas, patrimonio,
  };
}
