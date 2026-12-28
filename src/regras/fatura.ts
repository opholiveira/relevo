import { noMes, partes, type Dia } from './datas';

export interface Cartao { fecha: number; vence: number }

/** Dia em que a fatura desta compra vence. Compra no dia do fechamento já vai para a próxima. */
export function vencimentoDaCompra(compra: Dia, { fecha, vence }: Cartao): Dia {
  const p = partes(compra);
  const fechaNoMes = partes(noMes(p.a, p.m, fecha)).d;
  const mes = p.m + (p.d >= fechaNoMes ? 1 : 0) + (vence <= fecha ? 1 : 0);
  return noMes(p.a, mes, vence);
}
