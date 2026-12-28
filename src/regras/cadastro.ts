/** O que a pessoa cadastra. Tudo o que o app mostra é calculado a partir daqui. */
import { diaUtil, inicioDoMes, noMes, partes, somaMeses, type Dia } from './datas';
import { dividir } from './dinheiro';
import type { Cartao } from './fatura';
import { HORIZONTE, montar, type Categoria, type Dados, type Estado, type Lancamento } from './modelo';

export type Quando = { tipo: 'dia'; n: number } | { tipo: 'util'; n: number };

/** Algo que se repete todo mês: salário, conta fixa, assinatura, meta. */
export interface Regra {
  id: string; desc: string; tipo: 'salario' | 'conta' | 'meta'; cat?: Categoria;
  via?: 'conta' | 'cartao'; cartao?: string;
  quando: Quando;
  /** Vale entre estes dias, incluindo os dois. */
  desde: Dia; ate?: Dia;
  /** Valores em ordem: cada um vale do seu mês em diante. */
  valores: { mes: Dia; centavos: number }[];
  /** Mudanças de um mês só, pela chave do mês. null pula o mês. */
  so?: Record<number, { centavos?: number; dia?: Dia } | null>;
  /** Só em contribuições: para qual meta. Sem isto, vai para a reserva. */ meta?: string;
  /** Para ao somar este total. A última contribuição é só o que falta. */
  total?: number;
}
export interface Compra {
  id: string; dia: Dia; centavos: number; desc: string; cat: Categoria;
  via: 'conta' | 'cartao'; cartao?: string; vezes: number;
  /** Vencimento da fatura da primeira parcela, quando o banco informou. Vale mais do que a conta pelo dia de fechamento. */ fatura?: Dia;
  /** Já foi conferida com um arquivo do banco. */ banco?: true;
}
export interface Extra { id: string; dia: Dia; centavos: number; desc: string; /** Sem isto, ainda não conta no saldo. */ recebidoEm?: Dia; banco?: true }

export interface Meta { id: string; nome: string; alvo: number; prazo?: Dia }
/** Dinheiro que foi da conta para a reserva, uma meta ou um investimento. Negativo é o caminho de volta. */
export interface Guardado {
  id: string; dia: Dia; centavos: number;
  meta?: string; /** Nome do investimento. */ inv?: string;
  /** Não passou pela conta: o que já existia antes do app, rendimento ou correção. */ fora?: true;
}

export interface Cadastro {
  /** O saldo inicial é o do começo deste dia. Nada antes dele mexe no saldo. */
  inicio: Dia; saldoInicial: number; reservaInicial: number;
  cartoes: Cartao[]; regras: Regra[]; compras: Compra[]; extras: Extra[];
  /** Valor total de cada investimento, informado à mão em cada dia. */
  investimentos: { dia: Dia; centavos: number; nome?: string }[];
  metas: Meta[]; guardados: Guardado[];
  /** Uma marca por linha de extrato já importada, para o mesmo arquivo nunca duplicar nada. */ importados: string[];
  /** Diferenças entre o saldo do app e o do banco, com sinal. */
  ajustes: { id: string; dia: Dia; centavos: number; desc?: string }[];
}

export function diaDaRegra(q: Quando, mes: Dia): Dia {
  const p = partes(mes);
  return q.tipo === 'dia' ? noMes(p.a, p.m, q.n) : diaUtil(p.a, p.m, q.n);
}
const valorNoMes = (r: Regra, mes: Dia) => r.valores.reduce((v, x) => (x.mes <= mes ? x.centavos : v), r.valores[0]?.centavos ?? 0);

/** Todas as vezes que a regra acontece, até o dia pedido. */
export function ocorrencias(r: Regra, ate: Dia): Lancamento[] {
  const saida: Lancamento[] = [];
  let resta = r.total ?? Infinity;
  // Um mês pode ter o dia mudado para o mês vizinho, por isso a folga de um mês no fim.
  for (let mes = inicioDoMes(r.desde); mes <= somaMeses(inicioDoMes(ate), 1) && resta > 0; mes = somaMeses(mes, 1)) {
    const normal = diaDaRegra(r.quando, mes), so = r.so?.[mes];
    if (so === null || normal < r.desde || (r.ate !== undefined && normal > r.ate)) continue;
    const centavos = Math.min(so?.centavos ?? valorNoMes(r, mes), resta), dia = so?.dia ?? normal;
    if (centavos <= 0) continue;
    resta -= centavos;
    if (dia <= ate) saida.push({ id: `${r.id}:${mes}`, origem: r.id, dia, centavos, desc: r.desc, tipo: r.tipo, via: r.via ?? 'conta', cartao: r.cartao, cat: r.cat ?? 'Outros', ...(r.meta ? { meta: r.meta } : {}) });
  }
  return saida;
}

export function mudarSoNoMes(r: Regra, mes: Dia, mudanca: { centavos?: number; dia?: Dia } | null): Regra {
  const m = inicioDoMes(mes);
  return { ...r, so: { ...r.so, [m]: mudanca && { ...r.so?.[m], ...mudanca } } };
}
/** Os meses anteriores não mudam. Um ajuste de um mês só, mais à frente, continua valendo. */
export function mudarDaliEmDiante(r: Regra, mes: Dia, centavos: number): Regra {
  const m = inicioDoMes(mes), so = { ...r.so }, deste = so[m];
  if (deste) { const { centavos: _, ...resto } = deste; if (resto.dia === undefined) delete so[m]; else so[m] = resto; }
  return { ...r, so, valores: [...r.valores.filter(v => v.mes < m), { mes: m, centavos }] };
}

/** Muda valor, dia e forma de pagar de um mês em diante. Se o dia ou a forma muda, a regra antiga termina e outra começa, para o passado ficar como foi. */
export function mudarPagamento(r: Regra, mes: Dia, quando: Quando, centavos: number, novoId: string, via: Pick<Regra, 'via' | 'cartao'> = { via: r.via, cartao: r.cartao }): Regra[] {
  const nova = { ...mudarDaliEmDiante(r, mes, centavos), ...via }, m = inicioDoMes(mes);
  if (quando.tipo === r.quando.tipo && quando.n === r.quando.n && (via.via ?? 'conta') === (r.via ?? 'conta') && via.cartao === r.cartao) return [nova];
  if (inicioDoMes(r.desde) >= m) return [{ ...nova, quando }];
  return [{ ...r, ate: m - 1 }, { ...nova, id: novoId, quando, desde: m }];
}
/** Para de repetir depois de hoje. O que já aconteceu fica; se nada aconteceu, a regra some. */
export function encerrar(r: Regra, hoje: Dia): Regra[] {
  return ocorrencias(r, hoje).length ? [{ ...r, ate: hoje }] : [];
}
/** A próxima vez que a regra acontece, depois do dia dado. */
export const proxima = (r: Regra, depois: Dia): Lancamento | null =>
  ocorrencias(r, depois + 70).filter(l => l.dia > depois).sort((a, b) => a.dia - b.dia)[0] ?? null;

/** Uma compra vira um lançamento por parcela. */
export const parcelas = (c: Compra): Lancamento[] => dividir(c.centavos, c.vezes).map((centavos, k) => ({
  id: `${c.id}-${k}`, origem: c.id, dia: somaMeses(c.dia, k), compra: c.dia, centavos, desc: c.desc, tipo: 'gasto', via: c.via, cartao: c.cartao, cat: c.cat, ...(c.fatura !== undefined ? { fatura: c.fatura } : {}),
  ...(c.vezes > 1 ? { parcela: [k + 1, c.vezes] as [number, number] } : {}),
}));

export function expandir(c: Cadastro, ate: Dia): Dados {
  const recebido = c.extras.filter(x => x.recebidoEm !== undefined);
  return {
    inicio: c.inicio, saldoInicial: c.saldoInicial, reservaInicial: c.reservaInicial, cartoes: c.cartoes, ajustes: c.ajustes, investimentos: c.investimentos, guardados: c.guardados.map(g => ({ ...g, nome: c.metas.find(m => m.id === g.meta)?.nome ?? g.inv ?? 'Reserva' })),
    lancamentos: [
      ...c.regras.flatMap(r => ocorrencias(r, ate)), ...c.compras.flatMap(parcelas),
      ...recebido.map((x): Lancamento => ({ id: x.id, origem: x.id, dia: x.recebidoEm!, centavos: x.centavos, desc: x.desc, tipo: 'extra', via: 'conta', cat: 'Outros' })),
      // O acerto não é uma compra: entra na fatura, mas não nos gastos do Painel.
      ...c.cartoes.flatMap(k => (k.acertos ?? []).map((x): Lancamento => ({ id: x.id, dia: x.dia, centavos: x.centavos, desc: x.desc ?? 'Acerto com o banco', tipo: 'conta', via: 'cartao', cartao: k.id, cat: 'Outros' }))),
    ],
    previstos: c.extras.filter(x => x.recebidoEm === undefined).map(({ id, dia, centavos, desc }) => ({ id, dia, centavos, desc })).sort((a, b) => a.dia - b.dia),
  };
}
/** Do cadastro ao que aparece na tela. */
export const calcular = (c: Cadastro, hoje: Dia): Estado => montar(expandir(c, hoje + HORIZONTE + 31), hoje);

/* ---------- Metas ---------- */
/** Quanto guardar por mês para chegar no prazo, contando de amanhã. null se não há mais nenhum depósito até lá. */
export function guardarPorMes(falta: number, quando: Quando, hoje: Dia, prazo: Dia): number | null {
  if (falta <= 0) return 0;
  let n = 0;
  for (let m = inicioDoMes(hoje); m <= prazo; m = somaMeses(m, 1)) { const d = diaDaRegra(quando, m); if (d > hoje && d <= prazo) n++; }
  return n ? Math.ceil(falta / n) : null;
}
/** Dia do último depósito, guardando este valor por mês. */
export function quandoChega(falta: number, porMes: number, quando: Quando, hoje: Dia): Dia | null {
  if (falta <= 0) return hoje;
  if (porMes <= 0) return null;
  const n = Math.ceil(falta / porMes), primeiro = diaDaRegra(quando, inicioDoMes(hoje)) > hoje ? 0 : 1;
  return diaDaRegra(quando, somaMeses(inicioDoMes(hoje), primeiro + n - 1));
}
