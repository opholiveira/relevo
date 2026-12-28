import { describe, expect, it } from 'vitest';
import { dia, diaUtil, fimDoMes, noMes, partes, porExtenso, somaMeses } from '../src/regras/datas';
import { brl, dividir, inteiro } from '../src/regras/dinheiro';
import { livreHoje } from '../src/regras/livre';
import { vencimentoDaCompra } from '../src/regras/fatura';
import { interpretar } from '../src/regras/interpretar';

describe('dinheiro', () => {
  it('formata em reais', () => {
    expect(brl(123456)).toBe('1.234,56');
    expect(brl(5)).toBe('0,05');
    expect(brl(-123456789)).toBe('−1.234.567,89');
    expect(inteiro(11111)).toBe('111');
    expect(inteiro(-50)).toBe('0');
    expect(inteiro(-150)).toBe('−1');
  });
  it('põe os centavos que sobram na primeira parcela', () => {
    expect(dividir(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(dividir(60000, 6).reduce((a, b) => a + b)).toBe(60000);
  });
});

describe('datas', () => {
  it('dia 31 cai no último dia dos meses curtos', () => {
    expect(partes(noMes(2027, 2, 31))).toMatchObject({ a: 2027, m: 2, d: 28 });
    expect(partes(noMes(2028, 2, 31))).toMatchObject({ d: 29 });
    expect(partes(somaMeses(dia(2026, 12, 31), 2))).toMatchObject({ a: 2027, m: 2, d: 28 });
    expect(partes(somaMeses(dia(2027, 1, 31), 2))).toMatchObject({ m: 3, d: 31 });
    expect(partes(fimDoMes(dia(2027, 4, 3))).d).toBe(30);
  });
  it('acha o 5º dia útil pulando fim de semana e feriado', () => {
    expect(partes(diaUtil(2027, 1, 5))).toMatchObject({ m: 1, d: 8 });
    expect(partes(diaUtil(2027, 3, 5))).toMatchObject({ m: 3, d: 5 });
    // 1º de maio (sábado) e fim de semana
    expect(partes(diaUtil(2027, 5, 5))).toMatchObject({ d: 7 });
  });
  it('escreve por extenso', () => {
    expect(porExtenso(dia(2027, 3, 14))).toBe('14 de março');
    expect(porExtenso(dia(2027, 3, 1))).toBe('1º de março');
  });
});

describe('livre para hoje', () => {
  const base = { hoje: 100, saldo: 300000, minimo: 50000, gastosHoje: [], horizonte: 10 };
  const eventos = [{ dia: 104, centavos: -150000 }, { dia: 109, centavos: 400000 }];

  it('caso obrigatório: R$ 111,11, limitado pelo 9º dia', () => {
    const r = livreHoje({ ...base, eventos });
    expect(r.limite).toBe(11111);
    expect(r.livre).toBe(11111);
    expect(r.diaLimite).toBe(108);
    expect(r.dias).toBe(9);
    expect(r.falta).toBeNull();
  });
  it('desconta o gasto de hoje sem mudar o limite do dia', () => {
    const r = livreHoje({ ...base, eventos, gastosHoje: [{ dia: 100, centavos: 8000 }] });
    expect(r.limite).toBe(11111);
    expect(r.livre).toBe(3111);
  });
  it('nunca fica negativo quando passo do limite', () => {
    const r = livreHoje({ ...base, eventos, gastosHoje: [{ dia: 100, centavos: 20000 }] });
    expect(r.livre).toBe(0);
    expect(r.passou).toBe(8889);
  });
  it('avisa quando e quanto falta', () => {
    const r = livreHoje({ ...base, eventos: [{ dia: 111, centavos: -282000 }], horizonte: 45 });
    expect(r.livre).toBe(0);
    expect(r.falta).toEqual({ dia: 111, centavos: 32000 });
  });
  it('avisa quando o gasto de hoje é o que faz faltar, no dia em que o dinheiro sai', () => {
    const debito = livreHoje({ ...base, eventos, gastosHoje: [{ dia: 100, centavos: 120000 }] });
    expect(debito.livre).toBe(0);
    expect(debito.falta).toEqual({ dia: 104, centavos: 20000 });
    // No cartão, a mesma compra só sai da conta na fatura, depois do salário.
    const cartao = livreHoje({ ...base, eventos, gastosHoje: [{ dia: 109, centavos: 120000 }] });
    expect(cartao.livre).toBe(0);
    expect(cartao.falta).toBeNull();
  });
  it('ignora o que está fora do horizonte', () => {
    const r = livreHoje({ ...base, eventos: [{ dia: 110, centavos: -999999 }] });
    expect(r.limite).toBe(25000);
  });
});

describe('fatura', () => {
  const cartao = { fecha: 10, vence: 17 };
  it('compra antes do fechamento cai na fatura do mês', () => {
    expect(vencimentoDaCompra(dia(2027, 3, 9), cartao)).toBe(dia(2027, 3, 17));
  });
  it('compra no dia do fechamento ou depois vai para a próxima', () => {
    expect(vencimentoDaCompra(dia(2027, 3, 10), cartao)).toBe(dia(2027, 4, 17));
    expect(vencimentoDaCompra(dia(2027, 12, 20), cartao)).toBe(dia(2028, 1, 17));
  });
  it('vencimento antes do fechamento é no mês seguinte', () => {
    const c = { fecha: 28, vence: 5 };
    expect(vencimentoDaCompra(dia(2027, 3, 20), c)).toBe(dia(2027, 4, 5));
    expect(vencimentoDaCompra(dia(2027, 3, 29), c)).toBe(dia(2027, 5, 5));
  });
});

describe('interpretar lançamento', () => {
  const h = dia(2027, 3, 14);
  it.each([
    ['mercado 80 débito', { centavos: 8000, desc: 'Mercado', cat: 'Mercado', via: 'conta', dia: h, vezes: 1, tipo: 'gasto' }],
    ['mercado 80', { centavos: 8000, via: 'conta' }],
    ['tênis 600 cartão 6x', { centavos: 60000, desc: 'Tênis', cat: 'Compras', via: 'cartao', vezes: 6 }],
    ['notebook 2.899,90 10x', { centavos: 289990, via: 'cartao', vezes: 10 }],
    ['uber 23,90 ontem', { centavos: 2390, desc: 'Uber', cat: 'Transporte', dia: h - 1 }],
    ['recebi 300 venda do monitor', { centavos: 30000, desc: 'Venda do monitor', tipo: 'extra' }],
    ['R$ 1.200 dentista', { centavos: 120000, desc: 'Dentista', cat: 'Outros' }],
  ])('%s', (texto, esperado) => {
    expect(interpretar(texto, h)).toMatchObject(esperado);
  });
  it('não inventa valor', () => {
    expect(interpretar('mercado', h)).toBeNull();
    expect(interpretar('', h)).toBeNull();
    expect(interpretar('mercado 0', h)).toBeNull();
  });
});
