import { describe, expect, it } from 'vitest';
import { abrirDocumento, comCadastro } from '../src/dados/documento';
import { calcular, mudarPagamento, mudarSoNoMes, ocorrencias, type Cadastro, type Compra, type Regra } from '../src/regras/cadastro';
import { acertarFatura, cartoesAtivos, contasNoCartao, emAndamento, faturaFechada, faturas, novoCartao, parceladas, proximos, pulados, repetidas, tirarCartao, voltarNoMes } from '../src/regras/compromissos';
import { dia, partes } from '../src/regras/datas';
import { fechamentoDa, vencimentoDaCompra, type Cartao } from '../src/regras/fatura';
import { interpretar } from '../src/regras/interpretar';
import { gastos, saldoEm } from '../src/regras/modelo';

const hoje = dia(2026, 12, 28), ini = dia(2026, 12, 20), mes = dia(2026, 12, 1);
const azul: Cartao = { id: 'a', nome: 'Azul', limite: 500000, fecha: 10, vence: 17 };
const cad = (c: Partial<Cadastro> = {}): Cadastro => ({ inicio: ini, saldoInicial: 300000, reservaInicial: 0, cartoes: [azul], regras: [], compras: [], extras: [], investimentos: [], ajustes: [], metas: [], guardados: [], importados: [], ...c });
const compra = (c: Partial<Compra> = {}): Compra => ({ id: 'c', dia: hoje, centavos: 60000, desc: 'Tênis', cat: 'Compras', via: 'cartao', vezes: 1, ...c });
const conta = (r: Partial<Regra> = {}): Regra => ({ id: 'r', desc: 'Luz', tipo: 'conta', quando: { tipo: 'dia', n: 10 }, desde: hoje + 1, valores: [{ mes, centavos: 15000 }], ...r });

describe('faturas', () => {
  it('separa a fechada, a aberta e as futuras', () => {
    const c = cad({ compras: [compra({ id: 'x', dia: dia(2027, 1, 9), centavos: 5000 }), compra({ id: 'y', dia: dia(2027, 1, 12), vezes: 3 })] });
    expect(faturas(c, dia(2027, 1, 12), azul).map(f => [f.estado, f.vence, f.total])).toEqual([
      ['fechada', dia(2027, 1, 17), 5000], ['aberta', dia(2027, 2, 17), 20000], ['futura', dia(2027, 3, 17), 20000], ['futura', dia(2027, 4, 17), 20000]]);
  });
  it('depois de paga, a fatura sai da lista', () => {
    const c = cad({ compras: [compra({ dia: dia(2027, 1, 9) })] });
    expect(faturas(c, dia(2027, 1, 17), azul).map(f => f.estado)).toEqual(['aberta']);
  });
  it('sem nenhuma compra, mostra a aberta em zero', () => expect(faturas(cad(), hoje, azul)).toMatchObject([{ estado: 'aberta', total: 0 }]));
  it('a assinatura que ainda vai cair entra no total, mas não no que o banco mostra hoje', () => {
    const c = cad({ compras: [compra()], regras: [conta({ via: 'cartao', quando: { tipo: 'dia', n: 8 }, valores: [{ mes, centavos: 3990 }] })] });
    expect(faturas(c, hoje, azul)[0]).toMatchObject({ total: 63990, ateHoje: 60000 });
  });
  it.each([[10, 17], [28, 5], [31, 7], [5, 5], [1, 31], [30, 30]])('fecha %i e vence %i: a compra da véspera entra e a do dia não', (fecha, vence) => {
    for (let d = dia(2026, 11, 1); d < dia(2027, 6, 1); d++) {
      const v = vencimentoDaCompra(d, { fecha, vence }), f = fechamentoDa(v, { fecha, vence });
      expect(d).toBeLessThan(f);
      expect(vencimentoDaCompra(f, { fecha, vence })).toBeGreaterThan(v);
    }
  });
});

describe('acertar a fatura com o banco', () => {
  const c = cad({ compras: [compra({ centavos: 10000 })], regras: [conta({ via: 'cartao', quando: { tipo: 'dia', n: 8 } })] });
  const total = (x: Cadastro, i = 0) => faturas(x, hoje, x.cartoes[0])[i].ateHoje;
  it('para mais, para menos e duas vezes seguidas', () => {
    const um = acertarFatura(c, 'a', dia(2027, 1, 17), 42000, hoje, 'n1'), dois = acertarFatura(um, 'a', dia(2027, 1, 17), 9000, hoje, 'n2');
    expect(total(um)).toBe(42000); expect(total(dois)).toBe(9000);
  });
  it('sai no vencimento, sem virar gasto nem mexer no saldo de hoje', () => {
    const x = acertarFatura(c, 'a', dia(2027, 1, 17), 42000, hoje, 'n1'), a = calcular(c, hoje), b = calcular(x, hoje);
    expect(saldoEm(b, hoje)).toBe(saldoEm(a, hoje));
    expect(saldoEm(a, dia(2027, 1, 17)) - saldoEm(b, dia(2027, 1, 17))).toBe(32000);
    expect(gastos(b, ini, hoje)).toHaveLength(1);
  });
  it('a fechada também', () => {
    const h = dia(2027, 1, 12), v = faturaFechada(h, azul)!;
    expect(v).toBe(dia(2027, 1, 17));
    const x = acertarFatura(cad(), 'a', v, 7700, h, 'n');
    expect(faturas(x, h, x.cartoes[0]).map(f => f.total)).toEqual([7700, 0]);
    expect(faturaFechada(dia(2027, 1, 17), azul)).toBeNull();
  });
  it('valor igual não cria nada', () => expect(acertarFatura(c, 'a', dia(2027, 1, 17), 10000, hoje, 'n')).toBe(c));
  it('é guardado e lido de volta, e os dados da versão anterior continuam abrindo', () => {
    const d = comCadastro(acertarFatura(c, 'a', dia(2027, 1, 17), 9000, hoje, 'n'));
    expect(abrirDocumento(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(() => abrirDocumento(comCadastro(c))).not.toThrow();
    expect(() => abrirDocumento(comCadastro(cad({ cartoes: [{ ...azul, acertos: [{ id: 'z', dia: 1, centavos: 1.5 }] }] })))).toThrow();
  });
});

describe('mais de um cartão', () => {
  const preto: Cartao = { id: 'b', nome: 'Preto', limite: 0, fecha: 25, vence: 2 };
  it('o que já estava no primeiro continua nele', () => {
    const c = novoCartao(cad({ compras: [compra(), compra({ id: 'd', via: 'conta' })], regras: [conta({ via: 'cartao' })] }), preto);
    expect(c.compras.map(x => x.cartao)).toEqual(['a', undefined]); expect(c.regras[0].cartao).toBe('a');
  });
  it('sem uso, some; com uso, para de ser oferecido e continua cobrando', () => {
    const c = novoCartao(cad({ compras: [compra()] }), preto);
    expect(tirarCartao(c, 'b').cartoes.map(x => x.id)).toEqual(['a']);
    const x = tirarCartao(c, 'a');
    expect(cartoesAtivos(x).map(k => k.id)).toEqual(['b']);
    expect(calcular(x, hoje).eventos.map(e => e.centavos)).toEqual([-60000]);
  });
  it('sabe quais contas ainda dependem do cartão', () => {
    expect(contasNoCartao(cad({ regras: [conta({ via: 'cartao' }), conta({ id: 's' }), conta({ id: 't', via: 'cartao', ate: hoje })] }), 'a', hoje).map(r => r.id)).toEqual(['r']);
  });
  it('entende o nome do cartão no texto', () => {
    const ks = [{ id: 'a', nome: 'Nubank' }, { id: 'b', nome: 'Mercado Pago' }];
    expect(interpretar('tênis 600 nubank 6x', hoje, {}, ks)).toMatchObject({ via: 'cartao', cartao: 'a', desc: 'Tênis', vezes: 6 });
    expect(interpretar('mercado 80 mercado pago', hoje, {}, ks)).toMatchObject({ cartao: 'b', desc: 'Mercado', centavos: 8000 });
    expect(interpretar('mercado 80', hoje, {}, ks)).toMatchObject({ via: 'conta', desc: 'Mercado' });
    expect(interpretar('mercado 80', hoje, {}, ks)).not.toHaveProperty('cartao');
  });
});

describe('parcelas pela frente', () => {
  it('conta só as que faltam, pelo mês do pagamento', () => {
    const c = cad({ compras: [compra({ dia: dia(2026, 10, 5), vezes: 6 }), compra({ id: 'fim', dia: dia(2026, 8, 5), vezes: 2 }), compra({ id: 'avista' })] });
    const [p, ...resto] = parceladas(c, calcular(c, hoje));
    expect(resto).toEqual([]);
    expect(p).toMatchObject({ faltam: 3, resta: 30000, primeiro: dia(2027, 1, 1), ultimo: dia(2027, 3, 1) });
    expect(p.proxima.parcela).toEqual([4, 6]);
  });
  it.each([[10, 17], [28, 5], [31, 7], [5, 5], [1, 31], [30, 30]])('em andamento, fecha %i e vence %i: a parcela informada cai na fatura aberta', (fecha, vence) => {
    const k = { ...azul, fecha, vence };
    for (const h of [dia(2026, 12, 28), dia(2026, 12, 31), dia(2027, 2, 28), dia(2027, 3, 1), dia(2027, 3, 30), dia(2027, 3, 31), dia(2027, 1, 5), dia(2027, 1, 10)]) for (let n = 1; n <= 12; n++) {
      const x = emAndamento({ id: 'n', desc: 'Geladeira', cat: 'Compras', centavos: 25037, parcela: n, vezes: 12 }, k, h), c = cad({ cartoes: [k], compras: [x], inicio: h });
      const p = parceladas(c, calcular(c, h))[0], f = faturas(c, h, k).find(y => y.estado === 'aberta')!;
      expect(x.dia).toBeLessThanOrEqual(h);
      expect(f.itens.map(l => l.parcela)).toEqual([[n, 12]]); expect(f.total).toBe(25037);
      expect(p.faltam).toBeGreaterThanOrEqual(13 - n); expect(p.compra.centavos).toBe(25037 * 12);
    }
  });
});

describe('contas que se repetem', () => {
  it('trocar a forma de pagar não muda o que já passou', () => {
    const r = conta({ desde: dia(2026, 10, 1) }), [a, b] = mudarPagamento(r, dia(2027, 1, 1), r.quando, 15000, 'n', { via: 'cartao', cartao: 'a' });
    expect(ocorrencias(a, dia(2027, 3, 1)).map(l => [partes(l.dia).m, l.via])).toEqual([[10, 'conta'], [11, 'conta'], [12, 'conta']]);
    expect(ocorrencias(b, dia(2027, 2, 20)).map(l => [partes(l.dia).m, l.via, l.cartao])).toEqual([[1, 'cartao', 'a'], [2, 'cartao', 'a']]);
  });
  it('pular um mês e voltar atrás', () => {
    const jan = dia(2027, 1, 1), r = mudarSoNoMes(conta(), jan, null);
    expect(repetidas(cad({ regras: [r] }), hoje, 'conta')[0].proxima.dia).toBe(dia(2027, 2, 10));
    expect(pulados(r, hoje)).toEqual([jan]);
    expect(repetidas(cad({ regras: [voltarNoMes(r, jan)] }), hoje, 'conta')[0].proxima.dia).toBe(dia(2027, 1, 10));
  });
  it('os próximos 30 dias somam o que sai e o que entra, sem contar hoje', () => {
    const c = cad({ compras: [compra({ via: 'conta' }), compra({ id: 'p', vezes: 2 })], regras: [conta(), conta({ id: 's', tipo: 'salario', quando: { tipo: 'dia', n: 5 }, valores: [{ mes, centavos: 400000 }] })] });
    expect(proximos(calcular(c, hoje))).toMatchObject({ sai: 45000, entra: 400000, ate: dia(2027, 1, 27) });
  });
});

describe('casos que os erros plantados mostraram', () => {
  it('a compra com data futura não entra na conta do acerto', () => {
    const c = cad({ compras: [compra({ centavos: 10000 }), compra({ id: 'f', dia: dia(2027, 1, 5), centavos: 7000 })] }), v = dia(2027, 1, 17);
    expect(faturas(acertarFatura(c, 'a', v, 12000, hoje, 'n'), hoje, azul)[0]).toMatchObject({ ateHoje: 12000, total: 19000 });
  });
  it('um cartão já usado continua guardado, com a fatura inteira', () => {
    const verde: Cartao = { ...azul, id: 'b', nome: 'Verde', fecha: 25, vence: 2 }, c = cad({ cartoes: [azul, verde], compras: [compra({ cartao: 'b', vezes: 3 })] }), x = tirarCartao(c, 'b');
    expect(x.cartoes.map(k => [k.id, !!k.encerrado])).toEqual([['a', false], ['b', true]]);
    expect(faturas(x, hoje, verde)).toEqual(faturas(c, hoje, verde));
  });
});
