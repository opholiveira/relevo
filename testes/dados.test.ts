import { describe, expect, it } from 'vitest';
import { abrirBackup, criarBackup, NaoEhBackup, SenhaErrada } from '../src/dados/backup';
import { abrirDocumento, comCadastro, DadosInvalidos, VersaoNova } from '../src/dados/documento';
import { cadastroFicticio } from '../src/demo/dados';
import { calcular } from '../src/regras/cadastro';
import { deIso, dia, paraIso } from '../src/regras/datas';
import { lerValor } from '../src/regras/dinheiro';
import { aprender, interpretar } from '../src/regras/interpretar';

const hoje = dia(2027, 3, 14), doc = { ...comCadastro(cadastroFicticio(hoje)), aprendido: { padaria: { cat: 'Mercado' as const } } };
describe('backup', () => {
  it('volta idêntico, com o mesmo saldo, e não deixa nada legível no arquivo', async () => {
    const t = await criarBackup(doc, 'maçã verde 12'), d = await abrirBackup(t, 'maçã verde 12'.normalize('NFD'));
    expect(d).toEqual(doc);
    expect(calcular(d.cadastro, hoje).saldos).toEqual(calcular(doc.cadastro, hoje).saldos);
    expect(t).not.toMatch(/Aluguel|Notebook|cadastro/);
    expect(await criarBackup(doc, 'maçã verde 12')).not.toBe(t);
  });
  it('recusa senha errada, arquivo mexido e arquivo que não é backup', async () => {
    const t = await criarBackup(doc, 'senha-boa'), j = JSON.parse(t);
    await expect(abrirBackup(t, 'senha-ruim')).rejects.toBeInstanceOf(SenhaErrada);
    j.dados = (j.dados[0] === 'A' ? 'B' : 'A') + j.dados.slice(1);
    await expect(abrirBackup(JSON.stringify(j), 'senha-boa')).rejects.toBeInstanceOf(SenhaErrada);
    for (const x of ['', 'oi', '{}', '[1]', 'null']) await expect(abrirBackup(x, 'senha-boa')).rejects.toBeInstanceOf(NaoEhBackup);
  });
});
describe('formato dos dados', () => {
  it('recusa o que está quebrado, sem adivinhar', () => {
    const com = (f: (d: any) => void) => { const d = structuredClone(doc) as any; f(d); return () => abrirDocumento(d); };
    expect(com(() => {})).not.toThrow();
    for (const f of [(d: any) => { d.cadastro.saldoInicial = 10.5; }, (d: any) => { d.cadastro.compras[0].centavos = '80'; }, (d: any) => { delete d.cadastro.regras; },
      (d: any) => { d.cadastro.compras[1].id = d.cadastro.compras[0].id; }, (d: any) => { d.cadastro.compras[0].cat = 'Xis'; }, (d: any) => { d.cadastro.regras[0].quando.n = 0; }])
      expect(com(f)).toThrow(DadosInvalidos);
    expect(() => abrirDocumento(null)).toThrow(DadosInvalidos);
  });
  it('não abre dados de uma versão mais nova', () => expect(() => abrirDocumento({ ...doc, versao: 99 })).toThrow(VersaoNova));
  it('migra passo a passo, sem tocar no original', () => {
    const { aprendido: _, ...resto } = doc, v1 = { ...resto, versao: 1 }, antes = structuredClone(v1);
    const d = abrirDocumento(v1, { 1: x => ({ ...x, aprendido: {} }), 2: x => { x.cadastro.ajustes = []; return x; } }, 3);
    expect(d.versao).toBe(3); expect(d.aprendido).toEqual({}); expect(v1).toEqual(antes);
    expect(() => abrirDocumento(v1, {}, 2)).toThrow(DadosInvalidos);
  });
  it('da versão 1 para a 2: nada muda no saldo nem no patrimônio', () => {
    const v2 = structuredClone(doc) as any, h = hoje;
    v2.cadastro.guardados = []; v2.cadastro.metas = [];
    const v1 = structuredClone(v2); v1.versao = 1; for (const k of ['metas', 'guardados', 'importados']) delete v1.cadastro[k];
    const d = abrirDocumento(v1);
    expect(d).toEqual(v2); expect(calcular(d.cadastro, h).saldos).toEqual(calcular(v2.cadastro, h).saldos);
  });
});
it('lê valores digitados', () => {
  expect(['3050', '3.050', '3.050,2', '3050,25', '3050.25', 'R$ 80', '-120,50', '0', '12,'].map(lerValor)).toEqual([305000, 305000, 305020, 305025, 305025, 8000, -12050, 0, 1200]);
  expect(['', 'abc', '1,2,3', '1.23.4', '3.05,1', '12,345'].map(lerValor)).toEqual([null, null, null, null, null, null]);
});
it('datas do calendário do iPhone', () => { expect(deIso(paraIso(hoje))).toBe(hoje); expect(deIso('2027-02-30')).toBeNull(); expect(deIso('')).toBeNull(); });

describe('lançamento por texto', () => {
  it.each([
    ['mercado 80 dia 10', { dia: dia(2027, 3, 10), desc: 'Mercado' }], ['mercado 80 dia 20', { dia: dia(2027, 3, 20) }], ['mercado 80 dia 30', { dia: dia(2027, 2, 28) }],
    ['dia 10 mercado 80', { centavos: 8000, dia: dia(2027, 3, 10) }], ['farmácia 32,5 28/12', { centavos: 3250, dia: dia(2026, 12, 28) }],
    ['99 23,90 ontem', { centavos: 2390, desc: '99', cat: 'Transporte', dia: hoje - 1 }], ['99', { centavos: 9900 }], ['uber 23.90', { centavos: 2390 }],
    ['vou receber 500 freela dia 10', { centavos: 50000, desc: 'Freela', tipo: 'extra', previsto: true, dia: dia(2027, 4, 10) }],
    ['receber 500 do João amanhã', { desc: 'João', previsto: true, dia: hoje + 1 }], ['recebi 300 venda do monitor', { previsto: false, dia: hoje }],
  ])('%s', (t, x) => expect(interpretar(t, hoje)).toMatchObject(x));
  it('aprende a correção, e o que está escrito vence o que foi aprendido', () => {
    const lido = interpretar('padaria 12', hoje)!, a = aprender({}, lido, { ...lido, cat: 'Mercado', via: 'cartao' });
    expect(interpretar('Padaria 15', hoje, a)).toMatchObject({ cat: 'Mercado', via: 'cartao' });
    expect(interpretar('padaria da esquina 15', hoje, a)).toMatchObject({ cat: 'Mercado' });
    expect(interpretar('padaria 15 débito', hoje, a)).toMatchObject({ via: 'conta' });
    expect(interpretar('uber 15', hoje, a)).toMatchObject({ cat: 'Transporte', via: 'conta' });
    expect(aprender(a, lido, lido)).toBe(a);
    expect(interpretar('constructor 15', hoje, a)).toMatchObject({ cat: 'Outros' });
  });
});
