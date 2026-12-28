/** O que vem pela frente: faturas, parcelas e contas que se repetem. */
import { expandir, parcelas, proxima, type Cadastro, type Compra, type Regra } from './cadastro';
import { inicioDoMes, noMes, partes, somaMeses, type Dia } from './datas';
import { diaNaFatura, fechamentoDa, vencimentoDaCompra, type Cartao } from './fatura';
import { cartaoDe, saiEm, type Estado, type Evento, type Lancamento } from './modelo';

const soma = (ls: { centavos: number }[]) => ls.reduce((s, l) => s + l.centavos, 0);
export const cartoesAtivos = (c: Cadastro) => c.cartoes.filter(x => !x.encerrado);

/** O que entra e sai da conta nos próximos dias. O de hoje já está no saldo. */
export function proximos(e: Estado, dias = 30): { eventos: Evento[]; sai: number; entra: number; ate: Dia } {
  const ate = e.hoje + dias, eventos = e.eventos.filter(v => v.dia > e.hoje && v.dia <= ate && v.tipo !== 'ajuste');
  return { eventos, ate, sai: -soma(eventos.filter(v => v.centavos < 0)), entra: soma(eventos.filter(v => v.centavos > 0)) };
}

export interface Fatura {
  vence: Dia; fecha: Dia; estado: 'fechada' | 'aberta' | 'futura'; itens: Lancamento[]; total: number;
  /** Só o que já foi comprado. É isto que o banco mostra hoje. */
  ateHoje: number;
}
/** As faturas ainda não pagas de um cartão, da mais próxima em diante. A aberta aparece mesmo vazia. */
export function faturas(c: Cadastro, hoje: Dia, cartao: Cartao, quantas = 6): Fatura[] {
  const d = expandir(c, hoje + 31 * (quantas + 2)), ls = d.lancamentos.filter(l => l.via === 'cartao' && cartaoDe(d, l)?.id === cartao.id);
  const aberta = vencimentoDaCompra(hoje, cartao), r: Fatura[] = [];
  for (let k = -1; k < quantas; k++) {
    const vence = vencimentoDaCompra(hoje, cartao, k);
    if (vence <= hoje) continue;
    const itens = ls.filter(l => saiEm(d, l) === vence).sort((a, b) => b.centavos - a.centavos);
    if (k < 0 && !itens.length) continue;
    r.push({ vence, fecha: fechamentoDa(vence, cartao), estado: vence < aberta ? 'fechada' : vence === aberta ? 'aberta' : 'futura', itens, total: soma(itens), ateHoje: soma(itens.filter(l => (l.compra ?? l.dia) <= hoje)) });
  }
  while (r.length > 1 && !r[r.length - 1].itens.length && r[r.length - 1].estado === 'futura') r.pop();
  return r.slice(0, quantas);
}
/** Vencimento da fatura que já fechou e ainda não foi paga, se houver. */
export function faturaFechada(hoje: Dia, cartao: Pick<Cartao, 'fecha' | 'vence'>): Dia | null {
  const v = vencimentoDaCompra(hoje, cartao, -1);
  return v > hoje ? v : null;
}
/** Faz a fatura do app bater com a do banco. A diferença fica guardada como acerto. */
export function acertarFatura(c: Cadastro, id: string, vence: Dia, valor: number, hoje: Dia, novoId: string): Cadastro {
  const cartao = c.cartoes.find(x => x.id === id)!, d = expandir(c, hoje);
  const temos = soma(d.lancamentos.filter(l => l.via === 'cartao' && cartaoDe(d, l)?.id === id && (l.compra ?? l.dia) <= hoje && saiEm(d, l) === vence));
  const dia = diaNaFatura(vence, cartao, hoje);
  if (valor === temos || dia === null) return c;
  return { ...c, cartoes: c.cartoes.map(x => x.id === id ? { ...x, acertos: [...x.acertos ?? [], { id: novoId, dia, centavos: valor - temos }] } : x) };
}

/** Antes de existir um segundo cartão, o que não diz o cartão passa a dizer. Assim nada muda de fatura depois. */
export function novoCartao(c: Cadastro, novo: Cartao): Cadastro {
  const antes = c.cartoes[0]?.id ?? novo.id, marca = <T extends { via?: string; cartao?: string }>(x: T): T => x.via === 'cartao' && !x.cartao ? { ...x, cartao: antes } : x;
  return { ...c, cartoes: [...c.cartoes, novo], compras: c.compras.map(marca), regras: c.regras.map(marca) };
}
const doCartao = (c: Cadastro, id: string) => (x: { via?: string; cartao?: string }) => x.via === 'cartao' && (c.cartoes.some(k => k.id === x.cartao) ? x.cartao : c.cartoes[0]?.id) === id;
/** Contas que ainda serão cobradas neste cartão. */
export const contasNoCartao = (c: Cadastro, id: string, hoje: Dia) => c.regras.filter(doCartao(c, id)).filter(r => proxima(r, hoje));
/** Sem uso, some. Com compras, só deixa de ser oferecido. */
export function tirarCartao(c: Cadastro, id: string): Cadastro {
  const k = c.cartoes.find(x => x.id === id), usado = c.compras.some(doCartao(c, id)) || c.regras.some(doCartao(c, id)) || !!k?.acertos?.length;
  return { ...c, cartoes: usado ? c.cartoes.map(x => x.id === id ? { ...x, encerrado: true } : x) : c.cartoes.filter(x => x.id !== id) };
}

export interface Parcelada { compra: Compra; proxima: Lancamento; faltam: number; resta: number; primeiro: Dia; ultimo: Dia }
/** Compras parceladas que ainda têm fatura pela frente. Os meses são os do pagamento. */
export function parceladas(c: Cadastro, e: Estado): Parcelada[] {
  return c.compras.filter(x => x.via === 'cartao' && x.vezes > 1).flatMap(compra => {
    const ls = parcelas(compra).filter(l => saiEm(e.dados, l) > e.hoje);
    return ls.length ? [{ compra, proxima: ls[0], faltam: ls.length, resta: soma(ls), primeiro: inicioDoMes(saiEm(e.dados, ls[0])), ultimo: inicioDoMes(saiEm(e.dados, ls[ls.length - 1])) }] : [];
  }).sort((a, b) => a.ultimo - b.ultimo || a.compra.dia - b.compra.dia);
}
/** Parcelamento que começou antes do app: a parcela informada cai na fatura aberta, e o resto se ajeita em volta. */
export function emAndamento(p: { id: string; desc: string; cat: Compra['cat']; centavos: number; parcela: number; vezes: number }, cartao: Cartao, hoje: Dia): Compra {
  const k = p.parcela - 1, h = partes(hoje), perto = Math.min(hoje, noMes(h.a, h.m - k, 31), somaMeses(hoje, -k) + 3);
  const dia = diaNaFatura(vencimentoDaCompra(hoje, cartao), cartao, perto, k) ?? somaMeses(hoje, -k);
  return { id: p.id, desc: p.desc, cat: p.cat, dia, centavos: p.centavos * p.vezes, via: 'cartao', cartao: cartao.id, vezes: p.vezes };
}

/** O que se repete, pela ordem em que acontece. */
export const repetidas = (c: Cadastro, hoje: Dia, tipo: Regra['tipo']) =>
  c.regras.filter(r => r.tipo === tipo).flatMap(regra => { const p = proxima(regra, hoje); return p ? [{ regra, proxima: p }] : []; }).sort((a, b) => a.proxima.dia - b.proxima.dia);
/** Meses à frente em que a conta foi pulada. */
export const pulados = (r: Regra, hoje: Dia): Dia[] => Object.entries(r.so ?? {}).filter(([m, v]) => v === null && +m >= inicioDoMes(hoje)).map(([m]) => +m);
export const voltarNoMes = (r: Regra, mes: Dia): Regra => { const so = { ...r.so }; delete so[mes]; return { ...r, so }; };
