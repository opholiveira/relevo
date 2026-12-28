import { describe, expect, it } from 'vitest';
import { calcular, expandir, guardarPorMes, mudarDaliEmDiante, mudarSoNoMes, ocorrencias, parcelas, quandoChega, type Cadastro, type Compra, type Regra } from '../src/regras/cadastro';
import { dia, diaUtil, inicioDoMes, partes } from '../src/regras/datas';
import { vencimentoDaCompra } from '../src/regras/fatura';
import { livreHoje } from '../src/regras/livre';
import { custoDeVida, limiteDoCartao, mesesDeReserva, patrimonioEm, resumo, saldoEm } from '../src/regras/modelo';

const ini = dia(2027, 1, 1), hoje = dia(2027, 3, 14);
const vazio: Cadastro = { inicio: ini, saldoInicial: 300000, minimo: 50000, reservaInicial: 0, cartoes: [{ id: 'a', nome: 'Azul', limite: 500000, fecha: 10, vence: 17 }], regras: [], compras: [], extras: [], investimentos: [] };
const cad = (c: Partial<Cadastro>): Cadastro => ({ ...vazio, ...c });
const regra = (r: Partial<Regra> = {}): Regra => ({ id: 'r', desc: 'Salário', tipo: 'salario', quando: { tipo: 'dia', n: 5 }, desde: ini, valores: [{ mes: ini, centavos: 400000 }], ...r });
const compra = (c: Partial<Compra> = {}): Compra => ({ id: 'c', dia: hoje, centavos: 60000, desc: 'Tênis', cat: 'Compras', via: 'cartao', vezes: 1, ...c });
const datas = (r: Regra, ate: number) => ocorrencias(r, ate).map(l => { const p = partes(l.dia); return `${p.d}/${p.m}`; });

describe('salário e contas que se repetem', () => {
  it('dia fixo: dia 31 cai no último dia dos meses curtos', () =>
    expect(datas(regra({ quando: { tipo: 'dia', n: 31 } }), dia(2027, 4, 30))).toEqual(['31/1', '28/2', '31/3', '30/4']));
  it('5º dia útil', () => expect(datas(regra({ quando: { tipo: 'util', n: 5 } }), dia(2027, 3, 31))).toEqual(['8/1', '5/2', '5/3']));
  it('dia útil que o mês não tem fica no último do próprio mês', () => expect(partes(diaUtil(2027, 2, 23))).toMatchObject({ m: 2, d: 26 }));
  it('mais de um pagamento no mês', () => {
    const e = calcular(cad({ regras: [regra({ id: 'adi', quando: { tipo: 'dia', n: 20 }, valores: [{ mes: ini, centavos: 150000 }] }), regra({ valores: [{ mes: ini, centavos: 250000 }] })] }), hoje);
    expect(resumo(e, dia(2027, 2, 1)).entrou).toBe(400000);
  });
  const valores = (r: Regra) => ocorrencias(r, dia(2027, 5, 31)).map(l => l.centavos / 100);
  it('muda o valor só em um mês', () => expect(valores(mudarSoNoMes(regra(), dia(2027, 3, 20), { centavos: 500000 }))).toEqual([4000, 4000, 5000, 4000, 4000]));
  it('muda dali em diante, sem mexer no passado', () => expect(valores(mudarDaliEmDiante(regra(), dia(2027, 3, 20), 450000))).toEqual([4000, 4000, 4500, 4500, 4500]));
  it('dali em diante vence um ajuste do mesmo mês e respeita o de um mês à frente', () => {
    const r = mudarSoNoMes(mudarSoNoMes(regra(), dia(2027, 3, 1), { centavos: 1 }), dia(2027, 4, 1), { centavos: 700000 });
    expect(valores(mudarDaliEmDiante(r, dia(2027, 3, 1), 450000))).toEqual([4000, 4000, 4500, 7000, 4500]);
  });
  it('mudar só o dia guarda o valor, e mudar o valor guarda o dia', () => {
    const r = mudarSoNoMes(mudarSoNoMes(regra(), dia(2027, 2, 1), { dia: dia(2027, 1, 30) }), dia(2027, 2, 1), { centavos: 10000 });
    expect(ocorrencias(r, dia(2027, 2, 28)).map(l => [l.dia, l.centavos])).toEqual([[dia(2027, 1, 5), 400000], [dia(2027, 1, 30), 10000]]);
    expect(ocorrencias(r, dia(2027, 1, 31))).toHaveLength(2);
  });
  it('pula um mês e termina quando mandam', () =>
    expect(datas(mudarSoNoMes(regra({ ate: dia(2027, 4, 5) }), dia(2027, 2, 1), null), dia(2027, 9, 1))).toEqual(['5/1', '5/3', '5/4']));
});

describe('saldo inicial', () => {
  it('o que saiu antes do começo já está no saldo informado', () => {
    const e = calcular(cad({ inicio: hoje, compras: [compra({ dia: hoje - 60, via: 'conta' }), compra({ id: 'd', dia: dia(2026, 12, 20), centavos: 100000, vezes: 10 })] }), hoje);
    expect(saldoEm(e, hoje)).toBe(300000);
    // As faturas de março em diante ainda cobram as parcelas da compra antiga.
    expect(e.eventos[0]).toMatchObject({ dia: dia(2027, 3, 17), centavos: -10000 });
    expect(e.eventos[0].itens[0].parcela).toEqual([3, 10]);
  });
});

describe('entradas extras', () => {
  const x = { id: 'x', dia: hoje + 5, centavos: 100000, desc: 'Freela' };
  it('a futura aparece, mas não entra em conta nenhuma', () => {
    const e = calcular(cad({ extras: [x] }), hoje), sem = calcular(vazio, hoje);
    expect(e.dados.previstos).toHaveLength(1);
    expect(e.saldos).toEqual(sem.saldos);
    expect(e.livre).toEqual(sem.livre);
  });
  it('conta no dia em que foi recebida, e não no previsto', () => {
    const e = calcular(cad({ extras: [{ ...x, recebidoEm: hoje - 1 }] }), hoje);
    expect(e.dados.previstos).toHaveLength(0);
    expect([saldoEm(e, hoje - 2), saldoEm(e, hoje - 1), saldoEm(e, hoje + 5)]).toEqual([300000, 400000, 400000]);
  });
  it('a que passou da data sem chegar continua esperando', () => expect(calcular(cad({ extras: [{ ...x, dia: hoje - 9 }] }), hoje).dados.previstos).toHaveLength(1));
});

describe('cartões e parcelas', () => {
  it('cada parcela cai em uma fatura seguida, mesmo em mês curto', () => {
    const v = (d: number, fecha: number) => Array.from({ length: 5 }, (_, k) => partes(vencimentoDaCompra(d, { fecha, vence: 5 }, k)).m);
    expect(v(dia(2027, 1, 30), 31)).toEqual([2, 3, 4, 5, 6]);
    expect(v(dia(2027, 1, 31), 30)).toEqual([3, 4, 5, 6, 7]);
  });
  it('gera todas as parcelas, com os centavos que sobram na primeira', () =>
    expect(parcelas(compra({ centavos: 10000, vezes: 3 })).map(l => l.centavos)).toEqual([3334, 3333, 3333]));
  it('com dois cartões, cada compra vai para a fatura do seu', () => {
    const cartoes = [...vazio.cartoes, { id: 'b', nome: 'Preto', limite: 100000, fecha: 25, vence: 2 }];
    const e = calcular(cad({ cartoes, compras: [compra({ cartao: 'a' }), compra({ id: 'd', cartao: 'b', centavos: 7000 })] }), hoje);
    expect(e.eventos.map(v => [v.nome, v.dia, v.centavos])).toEqual([['Fatura Preto', dia(2027, 4, 2), -7000], ['Fatura Azul', dia(2027, 4, 17), -60000]]);
    expect(limiteDoCartao(e, 'b')).toEqual({ usado: 7000, disponivel: 93000 });
  });
  it('parcelar ocupa o limite inteiro, que volta a cada fatura paga', () => {
    const c = cad({ compras: [compra({ vezes: 6 })] });
    expect(limiteDoCartao(calcular(c, hoje), 'a').usado).toBe(60000);
    expect(limiteDoCartao(calcular(c, dia(2027, 4, 16)), 'a').usado).toBe(60000);
    expect(limiteDoCartao(calcular(c, dia(2027, 4, 17)), 'a').usado).toBe(50000);
  });
  it('assinatura futura no cartão não ocupa limite nem é dívida ainda', () => {
    const e = calcular(cad({ regras: [regra({ tipo: 'conta', via: 'cartao', quando: { tipo: 'dia', n: 20 }, desde: hoje, valores: [{ mes: ini, centavos: 3990 }] })] }), hoje);
    expect(limiteDoCartao(e, 'a').usado).toBe(0);
    expect(e.eventos[0]).toMatchObject({ tipo: 'fatura', centavos: -3990, dia: dia(2027, 4, 17) });
  });
  it('pagar a fatura não é gasto e não muda o patrimônio', () => {
    const e = calcular(cad({ compras: [compra({ dia: dia(2027, 2, 15) })] }), dia(2027, 3, 31)), v = dia(2027, 3, 17);
    expect(resumo(e, dia(2027, 2, 1)).total).toBe(60000);
    expect(resumo(e, dia(2027, 3, 1)).total).toBe(0);
    expect(saldoEm(e, v - 1) - saldoEm(e, v)).toBe(60000);
    const liquido = (d: number) => { const p = patrimonioEm(e, d); return p.contas - p.divida; };
    expect(liquido(v)).toBe(liquido(v - 1));
  });
  it('cartão ainda não cadastrado: o gasto não some', () => expect(saldoEm(calcular(cad({ cartoes: [], compras: [compra()] }), hoje), hoje)).toBe(240000));
});

describe('livre para hoje, com o cadastro inteiro', () => {
  it('compra parcelada hoje desconta só a primeira parcela, e as outras entram nas faturas', () => {
    const antes = calcular(vazio, hoje), e = calcular(cad({ compras: [compra({ vezes: 6 })] }), hoje);
    expect(e.livre.limite).toBe(antes.livre.limite);
    expect(e.livre.limite - e.livre.livre + e.livre.passou).toBe(10000);
  });
  it('parcela antiga que cai hoje não é gasto de hoje', () => {
    const e = calcular(cad({ compras: [compra({ dia: dia(2027, 1, 14), vezes: 6 })] }), hoje);
    expect(e.livre.livre).toBe(e.livre.limite);
  });
  it('reserva e investimentos ficam fora', () => {
    const e = calcular(cad({ reservaInicial: 9999999, investimentos: [{ dia: ini, centavos: 9999999 }] }), hoje);
    expect(e.livre).toEqual(calcular(vazio, hoje).livre);
  });
  it('a meta entra como compromisso', () => {
    const m = regra({ tipo: 'meta', quando: { tipo: 'dia', n: 20 }, desde: hoje, valores: [{ mes: ini, centavos: 100000 }] });
    expect(calcular(cad({ regras: [m] }), hoje).livre.limite).toBeLessThan(calcular(vazio, hoje).livre.limite);
  });
});

describe('metas, reserva e patrimônio', () => {
  const q = { tipo: 'dia', n: 20 } as const;
  it('calcula quanto guardar para chegar no prazo', () => {
    expect(guardarPorMes(100000, q, hoje, dia(2027, 5, 31))).toBe(33334);
    expect(guardarPorMes(100000, q, hoje, dia(2027, 3, 19))).toBeNull();
    expect(guardarPorMes(0, q, hoje, dia(2027, 5, 31))).toBe(0);
  });
  it('calcula quando chega, guardando um valor fixo', () => {
    expect(quandoChega(100000, 40000, q, hoje)).toBe(dia(2027, 5, 20));
    expect(quandoChega(100000, 40000, { tipo: 'dia', n: 5 }, hoje)).toBe(dia(2027, 6, 5));
    expect(quandoChega(100000, 0, q, hoje)).toBeNull();
  });
  it('a meta para sozinha, e o último depósito é só o que falta', () => {
    const m = regra({ tipo: 'meta', total: 100000, valores: [{ mes: ini, centavos: 40000 }] });
    expect(ocorrencias(m, dia(2028, 1, 1)).map(l => l.centavos)).toEqual([40000, 40000, 20000]);
  });
  it('reserva em meses de custo de vida, só com meses completos', () => {
    const c = cad({ reservaInicial: 500000, regras: [regra({ tipo: 'conta', valores: [{ mes: ini, centavos: 150000 }] }), regra({ id: 'm', tipo: 'meta', valores: [{ mes: ini, centavos: 10000 }] })],
      compras: [compra({ dia: dia(2027, 2, 3), via: 'conta', centavos: 50000 }), compra({ id: 'z', centavos: 999900 })] });
    const e = calcular(c, hoje);
    expect(custoDeVida(e)).toBe(175000); // (1.500 + 1.500 + 500) / 2: nem março, nem metas
    expect(mesesDeReserva(e)).toBe(3);   // 5.300 / 1.750 = 3,02
    expect(mesesDeReserva(calcular({ ...c, inicio: dia(2027, 3, 2) }, hoje))).toBeNull();
    expect(custoDeVida(calcular({ ...c, inicio: dia(2027, 1, 9) }, hoje))).toBe(200000); // janeiro incompleto fica fora
  });
  it('investimento vale o último valor informado', () => {
    const e = calcular(cad({ investimentos: [{ dia: hoje - 2, centavos: 90000 }, { dia: hoje - 20, centavos: 80000 }] }), hoje);
    expect([hoje - 30, hoje - 10, hoje].map(d => patrimonioEm(e, d).investimentos)).toEqual([0, 80000, 90000]);
  });
});

/* Cadastros sorteados, sempre os mesmos: o que tem que valer para qualquer pessoa. */
function sorteado(semente: number): { c: Cadastro; hoje: number } {
  let s = semente * 7919 + 1;
  const r = (a: number, b: number) => { s = (s * 16807) % 2147483647; return a + Math.floor(s / 2147483647 * (b - a + 1)); };
  const inicio = dia(2026, r(1, 12), r(1, 28)), h = inicio + r(0, 200);
  const cartoes = ['a', 'b'].slice(0, r(0, 2)).map(id => ({ id, nome: id, limite: 1e6, fecha: r(1, 31), vence: r(1, 31) }));
  const quando = () => ({ tipo: r(0, 1) ? 'dia' : 'util', n: r(1, 31) }) as Regra['quando'];
  return { hoje: h, c: {
    inicio, saldoInicial: r(0, 900000), minimo: r(0, 60000), reservaInicial: r(0, 900000), cartoes, investimentos: [{ dia: inicio, centavos: r(0, 900000) }],
    regras: [
      { id: 'sal', desc: 's', tipo: 'salario', quando: quando(), desde: inicio, valores: [{ mes: inicioDoMes(inicio), centavos: r(100000, 900000) }] },
      ...Array.from({ length: r(0, 6) }, (_, i): Regra => ({ id: `k${i}`, desc: 'c', tipo: r(0, 3) ? 'conta' : 'meta', via: 'conta', quando: quando(), desde: inicio, valores: [{ mes: inicioDoMes(inicio), centavos: r(1000, 90000) }] })),
      { id: 'ass', desc: 'a', tipo: 'conta', via: 'cartao', cartao: 'b', quando: quando(), desde: inicio, valores: [{ mes: inicioDoMes(inicio), centavos: 3990 }] },
    ],
    compras: Array.from({ length: r(0, 60) }, (_, i): Compra => { const cartao = r(0, 1); return { id: `c${i}`, dia: r(0, 9) ? inicio + r(0, h - inicio) : h, centavos: r(100, 90000), desc: 'x', cat: 'Outros', via: cartao ? 'cartao' : 'conta', cartao: r(0, 1) ? 'a' : 'b', vezes: cartao ? r(1, 12) : 1 }; }),
    extras: Array.from({ length: r(0, 4) }, (_, i) => ({ id: `x${i}`, dia: h, centavos: r(100, 90000), desc: 'e', ...(r(0, 1) ? { recebidoEm: inicio + r(0, h - inicio) } : {}) })),
  } };
}
const CASOS = Array.from({ length: 400 }, (_, i) => sorteado(i + 1));

describe('400 cadastros sorteados', () => {
  it('nenhum lançamento é contado duas vezes nem some', () => {
    for (const { c, hoje: h } of CASOS) {
      const e = calcular(c, h), ids = e.eventos.flatMap(v => v.itens.map(l => l.id));
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBe(e.dados.lancamentos.length);
    }
  });
  it('o patrimônio só muda com o que entrou e com o que foi gasto', () => {
    for (const { c, hoje: h } of CASOS) {
      const e = calcular(c, h), liquido = (d: number) => { const p = patrimonioEm(e, d); return p.contas + p.reserva + p.investimentos - p.divida; };
      const mudou = c.regras.length && e.dados.lancamentos.reduce((s, l) => {
        if (l.tipo === 'salario' || l.tipo === 'extra') return l.dia > c.inicio && l.dia <= h ? s + l.centavos : s;
        if (l.tipo === 'meta') return s;
        const d = l.via === 'cartao' ? l.compra ?? l.dia : l.dia;
        return d > c.inicio && d <= h ? s - l.centavos : s;
      }, 0);
      expect(liquido(h) - liquido(c.inicio)).toBe(mudou);
    }
  });
  it('gastar o limite todo dia nunca fura o mínimo, e um centavo a mais por dia fura', () => {
    let testados = 0;
    for (const { c, hoje: h } of CASOS) {
      const e = calcular({ ...c, compras: c.compras.filter(x => x.dia < h) }, h), l = e.livre;
      const sobra = (porDia: number) => Array.from({ length: 45 }, (_, i) => saldoEm(e, h + i) - porDia * (i + 1) - c.minimo);
      if (l.falta) { expect(Math.min(...sobra(0))).toBeLessThan(0); expect(l.livre).toBe(0); continue; }
      testados++;
      expect(Math.min(...sobra(l.limite))).toBeGreaterThanOrEqual(0);
      expect(Math.min(...sobra(l.limite + 1))).toBeLessThan(0);
      expect(l.livre).toBe(l.limite);
    }
    expect(testados).toBeGreaterThan(80);
  });
  it('gastar hoje não muda o limite do dia, seja no débito ou no cartão', () => {
    for (const { c, hoje: h } of CASOS) for (const via of ['conta', 'cartao'] as const) {
      const a = calcular(c, h).livre, b = calcular({ ...c, compras: [...c.compras, compra({ id: 'novo', dia: h, via, centavos: 5000, cartao: 'a' })] }, h).livre;
      expect(b.limite).toBe(a.limite);
      expect(b.livre).toBe(Math.max(0, a.livre - 5000));
    }
  });
});

it('caso obrigatório pelo cadastro: R$ 111,11 no 9º dia', () => {
  const c = cad({ inicio: hoje, regras: [regra({ quando: { tipo: 'dia', n: 23 }, desde: hoje }), regra({ id: 'al', tipo: 'conta', quando: { tipo: 'dia', n: 18 }, desde: hoje, valores: [{ mes: ini, centavos: 150000 }] })] });
  const d = expandir(c, hoje + 9);
  const r = livreHoje({ hoje, saldo: c.saldoInicial, minimo: c.minimo, gastosHoje: [], horizonte: 10, eventos: d.lancamentos.map(l => ({ dia: l.dia, centavos: l.tipo === 'salario' ? l.centavos : -l.centavos })) });
  expect(r).toMatchObject({ limite: 11111, dias: 9, diaLimite: hoje + 8 });
});
