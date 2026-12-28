import { describe, expect, it } from 'vitest';
import { abrirDocumento, comCadastro } from '../src/dados/documento';
import { cadastroFicticio } from '../src/demo/dados';
import { calcular, type Cadastro, type Compra, type Regra } from '../src/regras/cadastro';
import { dia } from '../src/regras/datas';
import { cenas, fechamento, paraFechar, titulo } from '../src/regras/fechamento';
import * as frases from '../src/regras/frases';
import { meses, resumo } from '../src/regras/modelo';

const nov = dia(2026, 11, 1), dez = dia(2026, 12, 1), jan = dia(2027, 1, 1);
const azul = { id: 'a', nome: 'Azul', limite: 0, fecha: 10, vence: 17 };
const compra = (id: string, d: number, centavos: number, c: Partial<Compra> = {}): Compra => ({ id, dia: d, centavos, desc: id, cat: 'Mercado', via: 'conta', vezes: 1, ...c });
const regra = (id: string, tipo: Regra['tipo'], n: number, centavos: number): Regra => ({ id, desc: id, tipo, quando: { tipo: 'dia', n }, desde: nov, valores: [{ mes: nov, centavos }] });
const cad = (c: Partial<Cadastro> = {}): Cadastro => ({ inicio: nov, saldoInicial: 100000, reservaInicial: 0, cartoes: [azul], regras: [regra('Salário', 'salario', 5, 400000), regra('Aluguel', 'conta', 10, 150000)], compras: [], extras: [], investimentos: [], ajustes: [], metas: [], guardados: [], importados: [], ...c });

describe('mês que começou pela metade', () => {
  const c = cad({ inicio: dia(2026, 12, 20), regras: [], compras: [compra('x', dia(2026, 12, 28), 5000), compra('y', dia(2027, 1, 3), 9000)] });
  const e = calcular(c, dia(2027, 1, 5)), d = resumo(e, dez), j = resumo(e, jan);
  it('sabe desde que dia há dados', () => expect([d.desde, d.completo, j.desde, j.completo]).toEqual([19, false, 0, true]));
  it('não serve de comparação', () => expect(frases.ritmo(j, d)).toMatch(/^Você gastou R\$\s90 em janeiro$/));
  it('uma compra registrada antes do começo conta como informação', () => {
    const x = calcular({ ...c, compras: [compra('z', dia(2026, 12, 15), 100)] }, dia(2027, 1, 5));
    expect(resumo(x, dez).desde).toBe(14);
  });
  it('quem começou no dia 1º pode comparar', () => {
    const x = calcular({ ...c, inicio: dez }, dia(2027, 1, 5));
    expect(frases.ritmo(resumo(x, jan), resumo(x, dez))).toMatch(/a\s+mais que em dezembro/);
  });
  it('o fechamento conta só desde o dia em que começou', () => { const f = fechamento(e, dez); expect([f.de, f.saldos.length, f.saldos[0]]).toEqual([dia(2026, 12, 20), 13, 100000]); expect(titulo(f, 'saldo')).toMatch(/^Você fechou dezembro com R\$\s950$/); });
});

describe('muito tempo de uso', () => {
  it('parcelas passam de 12 meses e dizem o ano certo', () => {
    const m = resumo(calcular(cad({ compras: [compra('Sofá', dia(2026, 12, 2), 240000, { via: 'cartao', vezes: 24 })] }), dia(2026, 12, 28)), dez);
    expect(m.parcelas).toHaveLength(24);
    expect(frases.parcelas(m)).toBe('As parcelas acabam em novembro de 2028');
  });
  it('o patrimônio mostra os últimos 12 meses', () => {
    const e = calcular(cad(), dia(2028, 3, 8)), m = resumo(e, dia(2028, 3, 1));
    expect(meses(e)).toHaveLength(17);
    expect([m.patrimonio.length, m.patrimonio[0].mes, m.patrimonio[11].mes]).toEqual([12, dia(2027, 4, 1), dia(2028, 3, 1)]);
  });
});

describe('fechamento', () => {
  const c = cad({ compras: [compra('Feira', dia(2026, 11, 8), 20000), compra('Feira 2', dia(2026, 12, 8), 30000), compra('Pão', dia(2026, 12, 8), 1000), compra('Tênis', dia(2026, 12, 12), 60000, { via: 'cartao', vezes: 6, cat: 'Compras' }), compra('Jan', dia(2027, 1, 2), 7000, { via: 'cartao' })] });
  const f = fechamento(calcular(c, dia(2027, 1, 3)), dez);
  it('o saldo vai do fim do mês anterior ao último dia', () => {
    expect([f.saldos.length, f.saldos[0], f.saldos[31]]).toEqual([32, 330000, 549000]);
    expect(f.saldos[31] - f.saldos[0]).toBe(f.m.sobra);
  });
  it('compara cada categoria com o mês anterior', () => {
    expect(f.categorias).toEqual([{ nome: 'Mercado', centavos: 31000, antes: 20000 }, { nome: 'Compras', centavos: 10000, antes: 0 }]);
    expect(titulo(f, 'categorias')).toMatch(/^Mercado levou R\$\s310, R\$\s110 a mais que em novembro$/);
  });
  it('mostra o que foi comprado no dia mais caro', () => { expect(f.maiores.map(l => l.desc)).toEqual(['Feira 2', 'Pão']); expect(f.semCompra).toBe(29); });
  it('o mês seguinte só conta o que já estava marcado', () => {
    // A compra de 2 de janeiro cai na mesma fatura, mas veio depois.
    expect(f.seguinte).toEqual({ mes: jan, entra: 400000, contas: 150000, faturas: 10000, metas: 0, sai: 160000 });
  });
  it('sem gastos e sem contas, sobra só a cena do saldo', () => {
    expect(cenas(fechamento(calcular(cad({ regras: [], inicio: dez, ajustes: [{ id: 'j', dia: dez, centavos: 5 }] }), jan), dez))).toEqual(['saldo']);
  });
  it('as contas do exemplo fecham em todos os meses', () => {
    const hoje = dia(2027, 1, 4), e = calcular(cadastroFicticio(hoje), hoje);
    for (const m of meses(e).slice(1, -1)) {
      const x = fechamento(e, m);
      expect(cenas(x)).toHaveLength(5);
      expect(x.saldos[x.saldos.length - 1] - x.saldos[0]).toBe(x.m.sobra);
      expect(x.categorias.reduce((s, k) => s + k.centavos, 0)).toBe(x.m.total);
      expect(cenas(x).map(k => titulo(x, k)).join()).not.toMatch(/NaN|undefined|!/);
    }
  });
});

describe('quando oferecer o fechamento', () => {
  const em = (d: number, fechado?: number, c = cad()) => paraFechar(calcular(c, d), fechado);
  it('nos dez primeiros dias do mês seguinte', () => expect([em(dia(2026, 12, 31)), em(jan), em(dia(2027, 1, 10)), em(dia(2027, 1, 11))]).toEqual([null, dez, dez, null]));
  it('uma vez só', () => expect([em(jan, dez), em(jan, nov), em(dia(2027, 2, 1), dez)]).toEqual([null, dez, jan]));
  it('nunca de um mês sem nada', () => expect([em(jan, undefined, cad({ inicio: jan })), em(jan, undefined, cad({ inicio: dez, regras: [] }))]).toEqual([null, null]));
  it('fica salvo, e dados sem ele continuam abrindo', () => {
    const d = comCadastro(cad());
    expect(abrirDocumento(JSON.parse(JSON.stringify({ ...d, fechado: dez }))).fechado).toBe(dez);
    expect(abrirDocumento(JSON.parse(JSON.stringify(d))).fechado).toBeUndefined();
    expect(() => abrirDocumento({ ...d, fechado: 'dezembro' })).toThrow();
  });
});

describe('comparações do fechamento', () => {
  it('não compara com um mês que começou pela metade', () => {
    const c = cad({ inicio: dia(2026, 11, 20), compras: [compra('a', dia(2026, 11, 25), 5000), compra('b', dia(2026, 12, 5), 9000)] }), f = fechamento(calcular(c, jan), dez);
    expect(f.antes).toBeNull();
    expect(titulo(f, 'categorias')).toMatch(/a maior parte dos gastos$/);
  });
  it('"Outros" compara também as categorias pequenas que foram juntadas nele', () => {
    const c = cad({ compras: [compra('a', dia(2026, 11, 5), 3000, { cat: 'Lazer' }), compra('b', dia(2026, 11, 6), 1000, { cat: 'Outros' }), compra('c', dia(2026, 12, 5), 100000), compra('d', dia(2026, 12, 6), 2000, { cat: 'Lazer' }), compra('e', dia(2026, 12, 7), 500, { cat: 'Outros' })] });
    expect(fechamento(calcular(c, jan), dez).categorias[1]).toEqual({ nome: 'Outros', centavos: 2500, antes: 4000 });
  });
});
