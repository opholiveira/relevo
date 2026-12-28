import { noMes, partes, type Dia } from './datas';

export interface Cartao { id: string; nome: string; limite: number; fecha: number; vence: number }

/**
 * Dia em que a fatura desta compra vence. Compra no dia do fechamento já vai para a próxima.
 * A parcela k (a primeira é 0) cai sempre k faturas depois: contar pela data dela pularia meses curtos.
 */
export function vencimentoDaCompra(compra: Dia, { fecha, vence }: Pick<Cartao, 'fecha' | 'vence'>, k = 0): Dia {
  const p = partes(compra);
  const fechaNoMes = partes(noMes(p.a, p.m, fecha)).d;
  return noMes(p.a, p.m + k + (p.d >= fechaNoMes ? 1 : 0) + (vence <= fecha ? 1 : 0), vence);
}
