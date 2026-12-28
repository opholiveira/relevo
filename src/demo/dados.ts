/** Pessoa fictícia. Nada aqui vem de dados reais, e nada aqui é gravado no aparelho. */
import { diaUtil, inicioDoMes, noMes, partes, somaMeses, type Dia } from '../regras/datas';
import { dividir } from '../regras/dinheiro';
import type { Categoria, Dados, Lancamento } from '../regras/modelo';

const LOJAS: [Categoria, string, number, number, number][] = [
  // categoria, nome, de, até (reais), peso
  ['Mercado', 'Supermercado', 48, 164, 5], ['Mercado', 'Feira', 22, 58, 3], ['Mercado', 'Açougue', 34, 82, 2],
  ['Restaurantes', 'Almoço', 24, 46, 6], ['Restaurantes', 'Padaria', 8, 26, 5], ['Restaurantes', 'Pizzaria', 54, 98, 2],
  ['Transporte', 'Uber', 12, 34, 5], ['Transporte', 'Gasolina', 80, 140, 1],
  ['Lazer', 'Cinema', 32, 64, 1], ['Lazer', 'Bar com amigos', 45, 110, 2],
  ['Outros', 'Farmácia', 18, 72, 2], ['Outros', 'Barbeiro', 45, 45, 1], ['Outros', 'Papelaria', 9, 28, 1],
];

export function dadosFicticios(hoje: Dia): Dados {
  let semente = 20270314;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const inicio = somaMeses(inicioDoMes(hoje), -6);
  const ls: Lancamento[] = [];
  let n = 0;
  const add = (l: Omit<Lancamento, 'id'>) => ls.push({ id: `f${n++}`, ...l });
  const mes = (i: number) => { const p = partes(somaMeses(inicio, i)); return [p.a, p.m] as const; };

  for (let i = 0; i <= 8; i++) {
    const [a, m] = mes(i);
    const pago = diaUtil(a, m, 5);
    const conta = (d: number, desc: string, centavos: number) =>
      add({ dia: noMes(a, m, d), centavos, desc, tipo: 'conta', via: 'conta', cat: 'Outros' });
    add({ dia: pago, centavos: 420000, desc: 'Salário', tipo: 'salario', via: 'conta', cat: 'Outros' });
    add({ dia: pago + 1, centavos: 40000, desc: 'Reserva', tipo: 'meta', via: 'conta', cat: 'Outros' });
    conta(10, 'Aluguel', 145000);
    conta(12, 'Luz', [13840, 12690, 14210, 15130, 17480, 18920, 18260, 17500, 17500][i]);
    conta(15, 'Internet', 9990);
    conta(20, 'Celular', 4990);
    add({ dia: noMes(a, m, 8), centavos: 3990, desc: 'Streaming', tipo: 'gasto', via: 'cartao', cat: 'Lazer' });
  }

  const parcelar = (i: number, d: number, desc: string, total: number, vezes: number) => {
    const [a, m] = mes(i), compra = noMes(a, m, d);
    dividir(total, vezes).forEach((centavos, k) =>
      add({ dia: somaMeses(compra, k), centavos, desc, tipo: 'gasto', via: 'cartao', cat: 'Compras', parcela: [k + 1, vezes] }));
  };
  parcelar(1, 21, 'Notebook', 289900, 10);
  parcelar(3, 6, 'Tênis', 47990, 4);
  parcelar(4, 18, 'Cadeira', 65900, 5);

  // O mês apertado: o carro quebrou.
  const [aa, am] = mes(4);
  add({ dia: noMes(aa, am, 13), centavos: 98000, desc: 'Conserto do carro', tipo: 'gasto', via: 'conta', cat: 'Transporte' });

  const pesos = LOJAS.reduce((s, l) => s + l[4], 0);
  for (let d = inicio; d <= hoje; d++) {
    const s = partes(d).sem, chance = s === 6 ? .98 : s === 5 ? .92 : s === 0 ? .72 : .66;
    const vezes = sorte() < chance ? (sorte() < .25 ? 2 : 1) : 0;
    // Hoje começa sem gastos, para o "livre para hoje" aparecer inteiro.
    for (let k = 0; k < (d === hoje ? 0 : vezes); k++) {
      let alvo = sorte() * pesos, j = 0;
      while ((alvo -= LOJAS[j][4]) > 0) j++;
      const [cat, desc, de, ate] = LOJAS[j];
      add({ dia: d, centavos: Math.round((de + sorte() * (ate - de)) * 10) * 10 - (sorte() < .4 ? 10 : 0), desc, tipo: 'gasto', via: sorte() < .14 ? 'cartao' : 'conta', cat });
    }
  }
  const [ea, em] = mes(5);
  add({ dia: noMes(ea, em, 19), centavos: 35000, desc: 'Venda do violão', tipo: 'extra', via: 'conta', cat: 'Outros' });

  return {
    inicio, saldoInicial: 98000, minimo: 30000, cartao: { fecha: 10, vence: 17 }, reservaInicial: 620000,
    investimentos: [812000, 821500, 846000, 839500, 858000, 881000, 894500], lancamentos: ls,
  };
}
