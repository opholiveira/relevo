import { noMes, partes, type Dia } from './datas';

export interface Cartao {
  id: string; nome: string; /** 0 quando não foi informado. */ limite: number; fecha: number; vence: number;
  /** Diferenças entre a fatura do app e a do banco, com sinal. O dia diz em qual fatura entram. */
  acertos?: { id: string; dia: Dia; centavos: number; /** Estorno que veio na fatura do banco. */ desc?: string; banco?: true }[];
  /** Não aparece para compras novas, mas o que já foi comprado continua sendo cobrado. */
  encerrado?: boolean;
}

/**
 * Dia em que a fatura desta compra vence. Compra no dia do fechamento já vai para a próxima.
 * A parcela k (a primeira é 0) cai sempre k faturas depois: contar pela data dela pularia meses curtos.
 */
export function vencimentoDaCompra(compra: Dia, { fecha, vence }: Pick<Cartao, 'fecha' | 'vence'>, k = 0): Dia {
  const p = partes(compra);
  const fechaNoMes = partes(noMes(p.a, p.m, fecha)).d;
  return noMes(p.a, p.m + k + (p.d >= fechaNoMes ? 1 : 0) + (vence <= fecha ? 1 : 0), vence);
}
/** Dia em que fecha a fatura que vence na data dada. */
export function fechamentoDa(vencimento: Dia, { fecha, vence }: Pick<Cartao, 'fecha' | 'vence'>): Dia {
  const p = partes(vencimento);
  return noMes(p.a, p.m - (vence <= fecha ? 1 : 0), fecha);
}
/** Um dia que faça a parcela k cair na fatura pedida: o mais perto do dia dado, sem passar dele. */
export function diaNaFatura(vencimento: Dia, c: Pick<Cartao, 'fecha' | 'vence'>, ate: Dia, k = 0): Dia | null {
  for (let d = ate; d > ate - 70; d--) if (vencimentoDaCompra(d, c, k) === vencimento) return d;
  return null;
}
