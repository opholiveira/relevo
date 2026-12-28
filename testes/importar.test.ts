/** Todos os arquivos daqui são inventados, no formato que o Nubank usa. */
import { describe, expect, it } from 'vitest';
import { abrirDocumento, comCadastro, type Documento } from '../src/dados/documento';
import { aplicar, propor, type Item } from '../src/importar/conferir';
import { especie, FaltamColunas, LeituraInsegura, lerCsv, lerData, lerNumero, lerOfx, lerPdf, limpar, NaoReconhecido, doNome, decodificar, type Arquivo } from '../src/importar/leitura';
import { calcular, type Cadastro, type Regra } from '../src/regras/cadastro';
import { faturas } from '../src/regras/compromissos';
import { dia, inicioDoMes, paraIso, type Dia } from '../src/regras/datas';
import { saldoEm } from '../src/regras/modelo';

const hoje = dia(2026, 12, 28), ini = dia(2026, 12, 1), PIX = '•••.123.456-•• - BANCO FICTICIO (0999) Agência: 1 Conta: 22-3';
let n = 0; const id = () => `n${++n}`;
const doc = (c: Partial<Cadastro> = {}, x: Partial<Documento> = {}): Documento => ({ ...comCadastro({ inicio: ini, saldoInicial: 100000, reservaInicial: 0, cartoes: [{ id: 'k', nome: 'Nu', limite: 0, fecha: 10, vence: 17 }], regras: [], compras: [], extras: [], investimentos: [], ajustes: [], metas: [], guardados: [], importados: [], ...c }), ...x });
const regra = (id: string, tipo: Regra['tipo'], n: number, centavos: number): Regra => ({ id, desc: id, tipo, quando: { tipo: 'dia', n }, desde: ini, valores: [{ mes: ini, centavos }] });
type L = [Dia, number, string];
const reais = (c: number) => (c / 100).toFixed(2), br = (d: Dia) => paraIso(d).split('-').reverse().join('/');
const csv = (ls: L[]) => `Data,Valor,Identificador,Descrição\n${ls.map(([d, v, t], i) => `${br(d)},${reais(v)},id-${i},${t.includes(',') ? `"${t}"` : t}`).join('\n')}\n`;
const ofx = (ls: L[], saldo?: [Dia, number], cartao = false) => `OFXHEADER:100\n<OFX>\n<${cartao ? 'CREDITCARDMSGSRSV1' : 'BANKMSGSRSV1'}>\n<BANKTRANLIST>\n${ls.map(([d, v, t], i) => `<STMTTRN>\n<TRNTYPE>X</TRNTYPE>\n<DTPOSTED>${paraIso(d).replace(/-/g, '')}000000[-3:BRT]</DTPOSTED>\n<TRNAMT>${reais(v)}</TRNAMT>\n<FITID>id-${i}</FITID>\n<MEMO>${t.replace(/&/g, '&amp;')}</MEMO>\n</STMTTRN>`).join('\n')}\n</BANKTRANLIST>\n${saldo ? `<LEDGERBAL>\n<BALAMT>${reais(saldo[1])}</BALAMT>\n<DTASOF>${paraIso(saldo[0]).replace(/-/g, '')}000000[-3:BRT]</DTASOF>\n</LEDGERBAL>` : ''}</OFX>`;
const d = (x: number) => dia(2026, 12, x);
const todos = (x: Documento, a: Arquivo, cartao?: string, vence: Dia | null = null) => aplicar(x, a, propor(x, a, hoje, cartao, vence), hoje, id, { cartao, vence }).doc;
const saldo = (x: Documento, q = hoje) => saldoEm(calcular(x.cadastro, q), q);
const grupos = (is: Item[]) => is.map(i => `${i.grupo}:${i.destino.t}`);
const MESMO: L[] = [[d(3), -4590, 'Compra no débito - PADARIA FICTICIA'], [d(3), -4590, 'Compra no débito - PADARIA FICTICIA'], [d(5), 30000, `Transferência recebida pelo Pix - FULANA DE TAL - ${PIX}`], [d(9), -12000, `Transferência enviada pelo Pix|BELTRANO E FILHOS`]];

describe('leitura', () => {
  it('valores e datas, com o sinal certo', () => {
    expect(['-50.00', '1.234,56', 'R$ -1.234,56', '-R$ 10,00', '−3,5', '+8.00', '45.9', '', 'abc', '12,345'].map(lerNumero)).toEqual([-5000, 123456, -123456, -1000, -350, 800, 4590, null, null, null]);
    expect(['28/12/2026', '2026-12-28', '28/12/26', '2026-12-28T10:00', '31/02/2026', '2026/12', ''].map(lerData)).toEqual([hoje, hoje, hoje, hoje, null, null, null]);
  });
  it('nomes sem CPF, agência nem conta', () => {
    const nome = (t: string) => limpar(t).nome;
    expect(nome(`Transferência enviada pelo Pix - JOANA DA SILVA - ${PIX}`)).toBe('Pix para Joana da Silva');
    expect(nome('Transferência recebida pelo Pix|Joana Silva')).toBe('Pix de Joana Silva');
    expect(nome(`Transferência Recebida - Joana - ${PIX}`)).toBe('Transferência de Joana');
    expect(nome(`Transferência enviada pelo Pix JOANA SILVA - ${PIX}`)).toBe('Pix para Joana Silva');
    expect(nome('Compra no débito via NuPay - LOJA X')).toBe('Loja X');
    expect(nome('Pagamento de boleto efetuado - COMPANHIA DE LUZ')).toBe('Companhia de Luz');
    expect(nome('Estorno - Compra no débito - LOJA X')).toBe('Estorno de Loja X');
    expect(limpar('•••• 1234 Loja Boa - NuPay - Parcela 3/10')).toEqual({ nome: 'Loja Boa', parcela: [3, 10] });
    expect(limpar('Posto 24/7')).toEqual({ nome: 'Posto 24/7' });
    expect(JSON.stringify(todos(doc(), lerCsv(csv(MESMO))))).not.toMatch(/123\.456|22-3|Agência/);
  });
  it('OFX da conta: linhas, período e saldo do banco', () => {
    const a = lerOfx(ofx([[d(3), -4590, 'Bar & Cia'], [d(4), 0, 'zero']], [d(28), 95410]), 'NU_1_01DEZ2026_31DEZ2026.ofx');
    expect(a).toMatchObject({ tipo: 'conta', de: d(1), ate: d(31), saldo: { dia: hoje, centavos: 95410 }, naoLidas: [] });
    expect(a.linhas.map(l => [l.dia, l.centavos, l.nome])).toEqual([[d(3), -4590, 'Bar & Cia']]);
    expect(lerOfx(ofx([[d(3), -1, 'x']]).replace('-0.01', 'erro')).naoLidas).toEqual(['x']);
    expect(() => lerOfx('oi')).toThrow(NaoReconhecido);
  });
  it('OFX sem as marcas de fechamento e em letras antigas', () => {
    const t = '<OFX><STMTTRN><DTPOSTED>20261203<TRNAMT>-10,50<MEMO>Açougue\n<STMTTRN><DTPOSTED>20261204<TRNAMT>20.00<NAME>B\n</OFX>';
    expect(lerOfx(decodificar(Uint8Array.from(t, c => c.charCodeAt(0)))).linhas.map(l => [l.centavos, l.nome])).toEqual([[-1050, 'Açougue'], [2000, 'B']]);
  });
  it('CSV da conta e da fatura, com aspas e vírgula no nome', () => {
    expect(lerCsv(csv([[d(3), -4590, 'Bar, Cia']])).linhas[0]).toMatchObject({ dia: d(3), centavos: -4590, nome: 'Bar, Cia' });
    const f = lerCsv('date,title,amount\n2026-12-03,Loja Boa - Parcela 3/10,100.00\n2026-12-04,Pagamento recebido,-50.00\n', 'Nubank_2026-12-17.csv');
    expect(f).toMatchObject({ tipo: 'cartao', vence: d(17) });
    expect(f.linhas.map(l => [l.centavos, l.parcela, especie(l, 'cartao')])).toEqual([[-10000, [3, 10], null], [5000, undefined, 'recebido']]);
    expect(lerCsv('date,category,title,amount\n2026-12-03,x,Loja 3/10,100.00').linhas[0]).toMatchObject({ nome: 'Loja', parcela: [3, 10] });
  });
  it('CSV de outro banco, com título antes da tabela; colunas estranhas são perguntadas e lembradas', () => {
    expect(lerCsv('Extrato;;\nData;Histórico;Valor\n03/12/2026;Loja;-1.045,90\nsaldo;;x\n')).toMatchObject({ linhas: [{ centavos: -104590, nome: 'Loja' }], naoLidas: ['saldo, x'] });
    const t = 'quando;o que;quanto\n03/12/2026;Loja;10,00';
    expect(() => lerCsv(t)).toThrow(FaltamColunas);
    const uso = { dia: 0, desc: 1, valor: 2, tipo: 'cartao' as const };
    expect(lerCsv(t, '', { 'quando|o que|quanto': uso })).toMatchObject({ tipo: 'cartao', linhas: [{ centavos: -1000 }] });
    expect(() => lerCsv(t, '', {}, { ...uso, valor: 1 })).toThrow(FaltamColunas);
    expect(() => lerCsv('oi')).toThrow(NaoReconhecido);
  });
  it('período e vencimento no nome do arquivo', () => {
    expect(doNome('NU_123_01NOV2026_30NOV2026.csv')).toEqual({ de: dia(2026, 11, 1), ate: dia(2026, 11, 30) });
    expect(doNome('Nubank_2026-12-17.ofx')).toEqual({ vence: d(17) }); expect(doNome('extrato.csv')).toEqual({});
  });
});

const FATURA = `Olá, Fulano.
Data de vencimento: 17 JAN 2027
FULANO DE TAL
FATURA 17 JAN 2027 EMISSÃO E ENVIO 10 JAN 2027
RESUMO DA FATURA ATUAL
Fatura anterior R$ 54,00
Pagamento recebido −R$ 54,00
Total de compras de todos os cartões, 10 DEZ a 10 JAN R$ 1.074,00
Outros lançamentos R$ 5,00
Total a pagar R$ 1.079,00
PRÓXIMAS FATURAS
Saldo em aberto da próxima fatura R$ 99,99
TRANSAÇÕES DE 10 DEZ A 10 JAN
Fulano D Tal R$ 1.074,00
12 DEZ •••• 5255 Loja Comercio de - Parcela 10/10 R$ 1.054,00
14 DEZ •••• 5255 Padaria R$ 30,00
03 JAN •••• 5255 Estorno de "Padaria" −R$ 10,00
03 JAN IOF de "Loja fora" R$ 5,00
Pagamentos -R$ 54,00
05 JAN Pagamento em 05 JAN −R$ 54,00
Em cumprimento à regulação do Banco Central
01 FEV linha que não é compra`.split('\n');
const EXTRATO = `FULANO DE TAL
01 DE DEZEMBRO DE 2026 a 31 DE DEZEMBRO DE 2026 VALORES EM R$
Total de entradas +300,00
Total de saídas -165,90
Movimentações
03 DEZ 2026 Total de saídas - 45,90
Compra no débito PADARIA FICTICIA 45,90
05 DEZ 2026 Total de entradas + 300,00
Transferência recebida pelo Pix FULANA DE TAL - •••.123.456-•• - BANCO 300,00
FICTICIO (0999) Agência: 1 Conta: 22-3
Total de saídas - 120,00
Compra no débito LOJA A 20,00
Transferência enviada pelo Pix BELTRANO - •••.123.456-•• 100,00
Saldo do dia 1.134,10`.split('\n');
describe('PDF', () => {
  it('fatura: lê tudo, com o ano certo na virada, e confere com o total', () => {
    const a = lerPdf(FATURA);
    expect(a.vence).toBe(dia(2027, 1, 17));
    expect(a.linhas.map(l => [paraIso(l.dia), l.centavos, l.nome, especie(l, 'cartao')])).toEqual([['2026-12-12', -105400, 'Loja Comercio de', null], ['2026-12-14', -3000, 'Padaria', null], ['2027-01-03', 1000, 'Estorno de Padaria', 'estorno'], ['2027-01-03', -500, 'IOF de "Loja fora"', null], ['2027-01-05', 5400, 'Pagamento em 05 JAN', 'recebido']]);
  });
  it('fatura: recusa quando falta uma linha, a linha é estranha ou não há total', () => {
    const sem = (r: RegExp, por = '') => () => lerPdf(FATURA.map(l => l.replace(r, por)));
    expect(sem(/^14 DEZ.*/)).toThrow(LeituraInsegura); expect(sem(/ R\$ 30,00/)).toThrow(LeituraInsegura);
    expect(sem(/^Total de compras.*/)).toThrow(LeituraInsegura); expect(sem(/^14 DEZ/, '31 FEV')).toThrow(LeituraInsegura);
    expect(() => lerPdf(['Boleto', 'R$ 10,00'])).toThrow(NaoReconhecido);
  });
  it('extrato: o total de cada dia precisa bater', () => {
    expect(lerPdf(EXTRATO).linhas.map(l => [paraIso(l.dia), l.centavos, l.nome])).toEqual([['2026-12-03', -4590, 'Padaria Ficticia'], ['2026-12-05', 30000, 'Pix de Fulana de Tal'], ['2026-12-05', -2000, 'Loja A'], ['2026-12-05', -10000, 'Pix para Beltrano']]);
    for (const [r, por] of [[/^Compra no débito LOJA A.*/, ''], [/PADARIA FICTICIA 45,90/, 'PADARIA 45,80'], [/LOJA A 20,00/, 'LOJA A 200,00']] as const) expect(() => lerPdf(EXTRATO.map(l => l.replace(r, por)))).toThrow(LeituraInsegura);
  });
});

describe('sem duplicar', () => {
  it('duas compras iguais no mesmo dia entram as duas; o mesmo arquivo de novo não muda nada', () => {
    const a = lerCsv(csv(MESMO)), x = todos(doc(), a);
    expect(x.cadastro.compras).toHaveLength(3); expect(saldo(x)).toBe(100000 - 4590 * 2 + 30000 - 12000);
    const de2 = propor(x, a, hoje);
    expect(de2.every(i => i.antiga && i.grupo === 'ja')).toBe(true);
    expect(todos(x, a)).toEqual(x); expect(todos(x, lerOfx(ofx(MESMO)))).toEqual(x);
  });
  it('arquivos que se sobrepõem dão o mesmo que o arquivo inteiro', () => {
    const inteiro = todos(doc(), lerCsv(csv(MESMO)));
    // Do começo até a linha p, e depois da linha q até o fim, sempre com dias inteiros.
    for (const [p, q] of [[2, 0], [3, 0], [3, 2], [4, 2], [2, 2]]) {
      const x = todos(todos(doc(), lerCsv(csv(MESMO.slice(0, p)))), lerCsv(csv(MESMO.slice(q))));
      expect([p, q, saldo(x), x.cadastro.compras.length]).toEqual([p, q, saldo(inteiro), 3]);
    }
  });
  it('mesmo dia e valor com outro nome: pergunta', () => {
    const x = todos(doc(), lerCsv(csv([[d(3), -4590, 'Loja A']])));
    expect(grupos(propor(x, lerCsv(csv([[d(3), -4590, 'Loja B']])), hoje))).toEqual(['confira:existe']);
    expect(grupos(propor(x, lerCsv(csv([[d(3), -4590, 'Loja A'], [d(3), -4590, 'Loja B']])), hoje))).toEqual(['ja:nada', 'novo:gasto']);
  });
  it('o que foi escrito à mão é reconhecido uma vez só, e a mesma compra em outro dia é nova', () => {
    const c = { id: 'm', dia: d(3), centavos: 4590, desc: 'Padaria', cat: 'Restaurantes' as const, via: 'conta' as const, vezes: 1 }, a = lerCsv(csv(MESMO.slice(0, 2)));
    expect(grupos(propor(doc({ compras: [c] }), a, hoje))).toEqual(['confira:existe', 'novo:gasto']);
    const x = todos(doc({ compras: [c] }), a);
    expect(x.cadastro.compras).toHaveLength(2); expect(x.cadastro.compras[0]).toMatchObject({ desc: 'Padaria', banco: true });
    expect(grupos(propor(x, lerCsv(csv([[d(4), -4590, 'Compra no débito - PADARIA FICTICIA']])), hoje))).toEqual(['novo:gasto']);
  });
});

describe('o que cada linha é', () => {
  const regras = [regra('Salário', 'salario', 5, 400000), regra('Aluguel', 'conta', 10, 150000), regra('Luz', 'conta', 12, 18000)];
  it('salário e contas previstas não entram de novo, e o valor real substitui o previsto', () => {
    const a = lerCsv(csv([[d(7), 410000, 'Transferência Recebida - EMPRESA FICTICIA'], [d(10), -150000, 'Pagamento de boleto efetuado - IMOBILIARIA'], [d(14), -17350, 'Pagamento de boleto efetuado - LUZ DO SUL']]));
    const x0 = doc({ regras }), is = propor(x0, a, hoje);
    expect(grupos(is)).toEqual(['confira:regra', 'ja:regra', 'confira:regra']);
    const x = todos(x0, a);
    expect(saldo(x)).toBe(100000 + 410000 - 150000 - 17350); expect(x.cadastro.compras).toHaveLength(0);
    // No mês seguinte, o nome do extrato já é conhecido.
    const j = lerCsv(csv([[dia(2027, 1, 20), -99900, 'Pagamento de boleto efetuado - IMOBILIARIA']]));
    expect(propor(x, j, dia(2027, 1, 25))[0]).toMatchObject({ grupo: 'confira', destino: { t: 'regra', id: 'Aluguel', mes: inicioDoMes(dia(2027, 1, 1)) } });
  });
  it('pagar a fatura não é gasto; guardar vai para a reserva; estorno não é entrada', () => {
    const c = { id: 'm', dia: d(3), centavos: 20000, desc: 'T', cat: 'Compras' as const, via: 'cartao' as const, vezes: 1 };
    const a = lerCsv(csv([[d(17), -20000, 'Pagamento de fatura'], [d(18), -10000, 'Aplicação RDB'], [d(19), 2500, 'Resgate RDB'], [d(20), 1000, 'Estorno - Compra no débito - LOJA']]));
    const x0 = doc({ compras: [c] }), is = propor(x0, a, hoje);
    expect(grupos(is)).toEqual(['ja:nada', 'novo:guardado', 'novo:guardado', 'novo:movimento']);
    const x = todos(x0, a), e = calcular(x.cadastro, hoje);
    expect(saldo(x)).toBe(100000 - 20000 - 7500 + 1000);
    expect(e.dados.lancamentos.filter(l => l.tipo !== 'gasto')).toHaveLength(0); expect(x.cadastro.guardados.map(g => g.centavos)).toEqual([10000, -2500]);
    const semCartao = todos(doc({ cartoes: [] }), lerCsv(csv([[d(17), -20000, 'Pagamento de fatura']])));
    expect(saldo(semCartao)).toBe(80000); expect(semCartao.cadastro.compras).toHaveLength(0);
  });
  it('extra que estava a receber passa a recebido no dia do banco', () => {
    const x = todos(doc({ extras: [{ id: 'e', dia: d(8), centavos: 30000, desc: 'Venda' }] }), lerCsv(csv(MESMO.slice(2, 3))));
    expect(x.cadastro.extras).toEqual([{ id: 'e', dia: d(8), centavos: 30000, desc: 'Venda', recebidoEm: d(5), banco: true }]);
  });
  it('a categoria corrigida é aprendida', () => {
    const a = lerCsv(csv([[d(3), -1000, 'Compra no débito - XYZ LTDA']])), x0 = doc(), is = propor(x0, a, hoje);
    const x = aplicar(x0, a, [{ ...is[0], destino: { t: 'gasto', cat: 'Lazer' } }], hoje, id).doc;
    expect(propor(x, lerCsv(csv([[d(9), -2000, 'Compra no débito - XYZ LTDA']])), hoje)[0].destino).toEqual({ t: 'gasto', cat: 'Lazer' });
  });
});

describe('fatura do cartão', () => {
  const f = (ls: L[], v = d(17)) => ({ ...lerOfx(ofx(ls, undefined, true)), vence: v });
  const k = doc().cadastro.cartoes[0], total = (x: Documento, vence: Dia) => { const h = vence - 1; return faturas(x.cadastro, h, k).find(q => q.vence === vence)?.total; };
  it('fica igual à do banco, mesmo com o fechamento em outro dia', () => {
    const v = dia(2027, 1, 17), a = f([[d(9), -5000, 'Loja A'], [d(20), -7000, 'Loja B'], [d(21), 1500, 'Estorno de "Loja A"'], [d(15), 90000, 'Pagamento recebido']], v), x = todos(doc(), a, 'k', v);
    expect(total(x, v)).toBe(10500); expect(total(x, d(17)) ?? 0).toBe(0);
    expect(todos(x, a, 'k', v)).toEqual(x);
  });
  it('parcela no meio: cria a compra inteira, e a fatura seguinte reconhece a próxima', () => {
    const jan = dia(2027, 1, 17), x = todos(doc(), f([[d(2), -10000, 'Loja - Parcela 3/10']]), 'k', d(17));
    expect(x.cadastro.compras[0]).toMatchObject({ centavos: 100000, vezes: 10, dia: dia(2026, 10, 2), fatura: dia(2026, 10, 17) });
    expect([total(x, d(17)), total(x, jan)]).toEqual([10000, 10000]);
    const y = f([[dia(2027, 1, 2), -10000, 'Loja - Parcela 4/10'], [dia(2027, 1, 2), -10000, 'Outra - Parcela 4/10']], jan), is = propor(x, y, dia(2027, 1, 12), 'k', jan);
    expect(grupos(is)).toEqual(['ja:existe', 'novo:gasto']);
  });
  it('parcela com a data da compra original não anda para trás de novo', () => {
    expect(todos(doc(), f([[dia(2026, 10, 2), -10000, 'Loja - Parcela 3/10']]), 'k', d(17)).cadastro.compras[0]).toMatchObject({ dia: dia(2026, 10, 2), fatura: dia(2026, 10, 17) });
  });
  it('o acerto feito à mão sai quando as compras chegam', () => {
    const x = doc({ cartoes: [{ ...k, acertos: [{ id: 'a', dia: d(5), centavos: 40000 }, { id: 'b', dia: d(15), centavos: 700 }] }] });
    const y = todos(x, f([[d(3), -38000, 'Loja']]), 'k', d(17));
    expect([total(y, d(17)), total(y, dia(2027, 1, 17))]).toEqual([38000, 700]);
  });
});

describe('saldo e histórico', () => {
  it('extrato de antes do começo estica o histórico sem mudar o saldo de hoje', () => {
    const x0 = doc({ reservaInicial: 50000 }), nov = dia(2026, 11, 1), a = lerOfx(ofx([[dia(2026, 11, 5), 200000, 'Pix'], [dia(2026, 11, 9), -30000, 'Loja'], [dia(2026, 11, 20), -10000, 'Aplicação RDB']]), 'NU_1_01NOV2026_30NOV2026.ofx');
    const r = aplicar(x0, a, propor(x0, a, hoje), hoje, id), e = calcular(r.doc.cadastro, hoje);
    expect([r.recuou, r.antes, r.depois]).toEqual([nov, 100000, 100000]);
    expect([saldoEm(e, nov), saldoEm(e, dia(2026, 11, 30))]).toEqual([100000 - 160000, 100000]);
    expect(r.doc.cadastro.reservaInicial).toBe(40000);
    expect(() => abrirDocumento(structuredClone(r.doc))).not.toThrow();
  });
  it('com dias sem informação no meio, não estica', () => {
    const a = lerCsv(csv([[dia(2026, 11, 5), -1000, 'Loja']])), r = aplicar(doc(), a, propor(doc(), a, hoje), hoje, id);
    expect(r.recuou).toBeUndefined(); expect(r.doc.cadastro.inicio).toBe(ini); expect(r.depois).toBe(100000);
  });
  it('usa o saldo do banco só quando pedido', () => {
    const a = lerOfx(ofx(MESMO, [d(20), 123456])), is = propor(doc(), a, hoje), r = (usarSaldo: boolean) => aplicar(doc(), a, is, hoje, id, { usarSaldo });
    expect(r(false).noDia).toEqual({ dia: d(20), app: 108820, banco: 123456 }); expect(r(false).depois).toBe(108820); expect(r(true).depois).toBe(123456);
  });
});
