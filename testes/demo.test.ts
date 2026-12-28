import { describe, expect, it } from 'vitest';
import { cadastroFicticio } from '../src/demo/dados';
import { calcular, type Compra } from '../src/regras/cadastro';
import { dia, partes } from '../src/regras/datas';
import * as frases from '../src/regras/frases';
import { gastos, meses, resumo, saldoEm } from '../src/regras/modelo';

const HOJES = [dia(2026, 12, 28), dia(2027, 1, 1), dia(2027, 3, 31), dia(2027, 8, 14)];

describe.each(HOJES)('dados fictícios em %i', hoje => {
  const e = calcular(cadastroFicticio(hoje), hoje);
  it('são sempre os mesmos', () => expect(cadastroFicticio(hoje)).toEqual(cadastroFicticio(hoje)));
  it('têm 6 meses de histórico e uma compra em 10x', () => {
    expect(meses(e)).toHaveLength(7);
    const n = e.dados.lancamentos.filter(l => l.desc === 'Notebook');
    expect(n).toHaveLength(10);
    expect(n.reduce((s, l) => s + l.centavos, 0)).toBe(289900);
  });
  it('têm um mês apertado, com o conserto do carro', () => {
    const sobras = meses(e).slice(0, 6).map(m => resumo(e, m).sobra);
    expect(sobras.indexOf(Math.min(...sobras))).toBe(4);
    expect(sobras[4]).toBeLessThan(0);
  });
  it('nunca deixam a conta negativa', () => expect(Math.min(...e.saldos)).toBeGreaterThan(0));
  it('dão um valor livre plausível', () => {
    expect(e.livre.falta).toBeNull();
    expect(e.livre.livre).toBeGreaterThan(1500);
    expect(e.livre.livre).toBeLessThan(40000);
  });
  it('fecham a conta: o que entrou é igual ao que saiu mais a sobra', () => {
    for (const k of meses(e)) {
      const m = resumo(e, k);
      expect(m.contas + m.debito + m.cartao + m.metas + m.sobra).toBe(m.entrou);
      expect(Object.values(m.categorias).reduce((a, b) => a + b)).toBe(m.total);
      expect(m.porDia.reduce((a, b) => a + b)).toBe(m.total);
    }
  });
  it('contam cada compra uma única vez', () => {
    const itens = e.eventos.flatMap(x => x.itens.map(l => l.id));
    expect(new Set(itens).size).toBe(itens.length);
    expect(itens.length).toBe(e.dados.lancamentos.length);
  });
});

describe('gastar hoje', () => {
  const hoje = dia(2027, 3, 14), d = cadastroFicticio(hoje), antes = calcular(d, hoje);
  const com = (c: Partial<Compra>) => calcular({ ...d, compras: [...d.compras,
    { id: 'x', dia: hoje, centavos: 3000, desc: 'Mercado', via: 'conta', cat: 'Mercado', vezes: 1, ...c }] }, hoje);
  it('no débito, desconta uma vez do limite e do saldo', () => {
    const e = com({});
    expect(e.livre.limite).toBe(antes.livre.limite);
    expect(antes.livre.livre - e.livre.livre).toBe(3000);
    expect(saldoEm(antes, hoje) - saldoEm(e, hoje)).toBe(3000);
  });
  it('no cartão, desconta do limite e não mexe no saldo de hoje', () => {
    const e = com({ via: 'cartao' });
    expect(e.livre.limite).toBe(antes.livre.limite);
    expect(antes.livre.livre - e.livre.livre).toBe(3000);
    expect(saldoEm(e, hoje)).toBe(saldoEm(antes, hoje));
  });
  it('aparece nos gastos do mês', () => expect(gastos(com({}), hoje, hoje)).toHaveLength(1));
});

describe('frases', () => {
  const hoje = dia(2026, 12, 28), e = calcular(cadastroFicticio(hoje), hoje), ms = meses(e).map(m => resumo(e, m));
  it('no primeiro mês não compara com um mês que não existe', () => {
    expect(frases.ritmo(ms[0], null)).toMatch(/^Você gastou R\$\s[\d.]+ em junho$/);
    expect(frases.patrimonio(ms[0])).toMatch(/^Seu patrimônio é de/);
  });
  it('imprime as frases para revisão', () => {
    const l = ms.map((m, i) => [m.nome, frases.salario(m), frases.ritmo(m, ms[i - 1] ?? null), frases.categorias(m), frases.diasQuentes(m), frases.parcelas(m), frases.patrimonio(m)].join(' | '));
    console.log(l.join('\n'), '\n', frases.explicar(e), partes(e.livre.diaLimite));
    expect(l.join()).not.toMatch(/NaN|undefined/);
  });
});
