/** Pessoa fictícia. Nada aqui vem de dados reais, e nada aqui é gravado no aparelho. */
import { inicioDoMes, noMes, partes, somaMeses, type Dia } from '../regras/datas';
import type { Cadastro, Compra, Regra } from '../regras/cadastro';
import type { Categoria } from '../regras/modelo';

const LOJAS: [Categoria, string, number, number, number][] = [
  // categoria, nome, de, até (reais), peso
  ['Mercado', 'Supermercado', 48, 164, 5], ['Mercado', 'Feira', 22, 58, 3], ['Mercado', 'Açougue', 34, 82, 2],
  ['Restaurantes', 'Almoço', 24, 46, 6], ['Restaurantes', 'Padaria', 8, 26, 5], ['Restaurantes', 'Pizzaria', 54, 98, 2],
  ['Transporte', 'Uber', 12, 34, 5], ['Transporte', 'Gasolina', 80, 140, 1],
  ['Lazer', 'Cinema', 32, 64, 1], ['Lazer', 'Bar com amigos', 45, 110, 2],
  ['Outros', 'Farmácia', 18, 72, 2], ['Outros', 'Barbeiro', 45, 45, 1], ['Outros', 'Papelaria', 9, 28, 1],
];

export function cadastroFicticio(hoje: Dia): Cadastro {
  let semente = 20270314;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const inicio = somaMeses(inicioDoMes(hoje), -6), mes = (i: number) => somaMeses(inicio, i);
  const noDia = (i: number, d: number) => { const p = partes(mes(i)); return noMes(p.a, p.m, d); };
  const compras: Compra[] = [];
  const comprar = (dia: Dia, desc: string, centavos: number, cat: Categoria, via: Compra['via'], vezes = 1) =>
    compras.push({ id: `f${compras.length}`, dia, desc, centavos, cat, via, vezes });
  const todoMes = (id: string, desc: string, tipo: Regra['tipo'], quando: Regra['quando'], centavos: number, mais: Partial<Regra> = {}): Regra =>
    ({ id, desc, tipo, quando, desde: inicio, valores: [{ mes: inicio, centavos }], ...mais });
  const LUZ = [13840, 12690, 14210, 15130, 17480, 18920, 18260];
  const regras = [
    todoMes('salario', 'Salário', 'salario', { tipo: 'util', n: 5 }, 420000),
    todoMes('reserva', 'Reserva', 'meta', { tipo: 'dia', n: 11 }, 40000),
    todoMes('aluguel', 'Aluguel', 'conta', { tipo: 'dia', n: 10 }, 145000),
    todoMes('luz', 'Luz', 'conta', { tipo: 'dia', n: 12 }, 17500, { so: Object.fromEntries(LUZ.map((centavos, i) => [mes(i), { centavos }])) }),
    todoMes('internet', 'Internet', 'conta', { tipo: 'dia', n: 15 }, 9990),
    todoMes('celular', 'Celular', 'conta', { tipo: 'dia', n: 20 }, 4990),
    todoMes('streaming', 'Streaming', 'conta', { tipo: 'dia', n: 8 }, 3990, { via: 'cartao', cat: 'Lazer' }),
  ];
  comprar(noDia(1, 21), 'Notebook', 289900, 'Compras', 'cartao', 10);
  comprar(noDia(3, 6), 'Tênis', 47990, 'Compras', 'cartao', 4);
  comprar(noDia(4, 18), 'Cadeira', 65900, 'Compras', 'cartao', 5);

  // O mês apertado: o carro quebrou.
  comprar(noDia(4, 13), 'Conserto do carro', 98000, 'Transporte', 'conta');

  const pesos = LOJAS.reduce((s, l) => s + l[4], 0);
  for (let d = inicio; d <= hoje; d++) {
    const s = partes(d).sem, chance = s === 6 ? .98 : s === 5 ? .92 : s === 0 ? .72 : .66;
    const vezes = sorte() < chance ? (sorte() < .25 ? 2 : 1) : 0;
    for (let k = 0; k < (d === hoje ? 0 : vezes); k++) {
      let alvo = sorte() * pesos, j = 0;
      while ((alvo -= LOJAS[j][4]) > 0) j++;
      const [cat, desc, de, ate] = LOJAS[j];
      const centavos = Math.round((de + sorte() * (ate - de)) * 10) * 10 - (sorte() < .4 ? 10 : 0);
      comprar(d, desc, centavos, cat, sorte() < .14 ? 'cartao' : 'conta');
    }
  }
  const venda = noDia(5, 19);
  return {
    inicio, saldoInicial: 98000, ajustes: [], reservaInicial: 620000, regras, compras,
    cartoes: [{ id: 'cartao', nome: 'Cartão', limite: 600000, fecha: 10, vence: 17 }],
    extras: [{ id: 'violao', dia: venda, centavos: 35000, desc: 'Venda do violão', recebidoEm: venda }],
    metas: [{ id: 'viagem', nome: 'Viagem', alvo: 480000, prazo: noDia(12, 15) }], importados: [],
    guardados: [90000, 60000, 45000, 30000, 0, 50000].flatMap((centavos, i) => centavos ? [{ id: `g${i}`, dia: i ? noDia(i, 22) : inicio, centavos, meta: 'viagem', ...(i ? {} : { fora: true as const }) }] : []),
    investimentos: [[512000, 517500, 523000, 528500, 534000, 540000, 546000], [300000, 304000, 323000, 311000, 324000, 341000, 348500]].flatMap((vs, k) => vs.map((centavos, i) => ({ dia: mes(i), centavos, nome: ['Tesouro', 'Fundo'][k] }))),
  };
}
