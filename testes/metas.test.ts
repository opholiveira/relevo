import { describe, expect, it } from 'vitest';
import { calcular, ocorrencias, type Cadastro, type Regra } from '../src/regras/cadastro';
import { dia } from '../src/regras/datas';
import { acertarMetas, andamento, corrigirGuardado, informarInvestimento, mover, renomearInvestimento, tirarMeta } from '../src/regras/metas';
import { guardadoEm, investidoEm, patrimonioEm, saldoEm } from '../src/regras/modelo';

const ini = dia(2027, 1, 1), hoje = dia(2027, 3, 14);
const contrib = (x: Partial<Regra> = {}): Regra => ({ id: 'r', desc: 'Viagem', tipo: 'meta', meta: 'm', quando: { tipo: 'dia', n: 5 }, desde: ini, valores: [{ mes: ini, centavos: 30000 }], ...x });
const cad = (c: Partial<Cadastro> = {}): Cadastro => ({ inicio: ini, saldoInicial: 500000, reservaInicial: 0, cartoes: [], regras: [contrib()], compras: [], extras: [], investimentos: [], ajustes: [], metas: [{ id: 'm', nome: 'Viagem', alvo: 200000 }], guardados: [], importados: [], ...c });
const tem = (c: Cadastro, m?: string, d = hoje) => guardadoEm(calcular(c, hoje), d, m), ate = dia(2028, 12, 31);
const fim = (c: Cadastro) => c.regras.reduce((s, r) => s + ocorrencias(r, ate).reduce((a, l) => a + l.centavos, 0), 0) + c.guardados.reduce((s, g) => s + g.centavos, 0);

describe('metas', () => {
  it('a contribuição para exatamente no valor da meta, com depósito, retirada ou meta menor', () => {
    const g = (centavos: number, i = 'g') => ({ id: i, dia: hoje, centavos, meta: 'm' });
    expect(fim(acertarMetas(cad(), hoje))).toBe(200000);
    expect(fim(acertarMetas(cad({ guardados: [g(50000)] }), hoje))).toBe(200000);
    expect(fim(acertarMetas(cad({ guardados: [g(-40000)] }), hoje))).toBe(200000);
    // Baixar a meta para menos do que já existe não apaga o que foi guardado.
    const menor = acertarMetas(cad({ metas: [{ id: 'm', nome: 'V', alvo: 10000 }] }), hoje);
    expect([tem(menor, 'm'), fim(menor)]).toEqual([90000, 90000]);
    expect(saldoEm(calcular(menor, hoje), hoje)).toBe(410000);
    const uma = acertarMetas(cad(), hoje); expect(acertarMetas(uma, hoje)).toEqual(uma); expect(acertarMetas(uma, dia(2027, 9, 1))).toEqual(uma);
  });
  it('meta completa e depois aumentada não inventa depósitos nos meses que passaram', () => {
    const c = acertarMetas(cad(), hoje), set = dia(2027, 9, 14), x = acertarMetas({ ...c, metas: [{ ...c.metas[0], alvo: 900000 }] }, set);
    expect(fim(x)).toBe(200000); expect(saldoEm(calcular(x, set), set)).toBe(300000);
  });
  it('contribuição que mudou de dia conta uma vez só', () => {
    const c = acertarMetas(cad({ regras: [contrib({ ate: dia(2027, 2, 28) }), contrib({ id: 'r2', desde: dia(2027, 3, 1), quando: { tipo: 'dia', n: 20 } })] }), hoje);
    expect([tem(c, 'm'), fim(c)]).toEqual([60000, 200000]);
  });
  it('andamento: quanto falta, quando chega e quanto seria preciso', () => {
    const c = acertarMetas(cad({ metas: [{ id: 'm', nome: 'V', alvo: 200000, prazo: dia(2027, 5, 31) }] }), hoje), a = andamento(c, calcular(c, hoje), c.metas[0]);
    expect(a).toMatchObject({ tem: 90000, falta: 110000, porMes: 30000, chega: dia(2027, 7, 5), precisa: 55000 });
    const p = cad({ regras: [] }), b = andamento(p, calcular(p, hoje), p.metas[0]); expect([b.chega, b.precisa]).toEqual([null, null]);
  });
  it('tirar a meta passa o dinheiro para a reserva e nada some', () => {
    const c = cad({ guardados: [{ id: 'g', dia: hoje, centavos: 5000, meta: 'm' }] }), t = tirarMeta(c, 'm', hoje), p = (x: Cadastro) => patrimonioEm(calcular(x, hoje), hoje);
    expect(p(t)).toEqual({ ...p(c), reserva: p(c).metas, metas: 0 }); expect(ocorrencias(t.regras[0], ate)).toHaveLength(3);
  });
});
describe('reserva e investimentos', () => {
  it('guardar tira da conta e não muda o patrimônio; retirar é o contrário', () => {
    const c = cad({ regras: [] }), g = mover(mover(c, { id: 'a', dia: hoje, centavos: 30000 }), { id: 'b', dia: hoje, centavos: -10000 }), e = calcular(g, hoje);
    expect([saldoEm(e, hoje), tem(g)]).toEqual([480000, 20000]);
  });
  it('o que já existia antes do app não aparece como crescimento; correções depois, sim', () => {
    const c0 = cad({ regras: [], metas: [{ id: 'm', nome: 'V', alvo: 1 }] }), e = (x: Cadastro) => calcular(x, hoje);
    const r = corrigirGuardado(c0, e(c0), 70000, 'x'); expect([tem(r), tem(r, undefined, ini)]).toEqual([70000, 70000]);
    const r2 = corrigirGuardado(r, e(r), 71000, 'y'); expect([tem(r2), tem(r2, undefined, hoje - 1)]).toEqual([71000, 70000]);
    const m = corrigirGuardado(c0, e(c0), 5000, 'z', 'm'); expect([tem(m, 'm'), tem(m, 'm', ini), saldoEm(e(m), hoje)]).toEqual([5000, 5000, 500000]);
  });
  it('investimento: valor informado, mais o que foi investido depois', () => {
    let c = informarInvestimento(cad({ regras: [] }), 'CDB', 100000, hoje - 10);
    c = informarInvestimento(c, 'CDB', 101000, hoje - 5); c = informarInvestimento(c, 'CDB', 102000, hoje - 5);
    expect(c.investimentos).toHaveLength(2);
    c = mover(c, { id: 'a', dia: hoje, centavos: 20000, inv: 'CDB' });
    const e = calcular(c, hoje); expect([investidoEm(e, ini, 'CDB'), investidoEm(e, hoje, 'CDB'), saldoEm(e, hoje)]).toEqual([100000, 122000, 480000]);
    expect(investidoEm(calcular(informarInvestimento(c, 'CDB', 125000, hoje), hoje), hoje, 'CDB')).toBe(125000);
    expect(patrimonioEm(calcular(renomearInvestimento(c, 'CDB', 'Outro'), hoje), hoje)).toEqual(patrimonioEm(e, hoje));
    const dois = informarInvestimento(c, 'Ações', 5000, hoje); expect(patrimonioEm(calcular(dois, hoje), hoje).investimentos).toBe(127000);
  });
});
