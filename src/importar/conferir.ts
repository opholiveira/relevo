/** Compara o arquivo do banco com o que já está no app e propõe o que fazer com cada linha. */
import { calcular, expandir, mudarSoNoMes, type Cadastro } from '../regras/cadastro';
import { somaMeses, type Dia } from '../regras/datas';
import { diaNaFatura, fechamentoDa, vencimentoDaCompra } from '../regras/fatura';
import { aprender, categoriaDe, chaveDe, lembrar, type Aprendido } from '../regras/interpretar';
import { cartaoDe, saiEm, saldoEm, type Categoria, type Lancamento } from '../regras/modelo';
import type { Documento } from '../dados/documento';
import { especie, mesmoMes, ultimaCompra, type Arquivo, type Linha } from './leitura';

export type Destino =
  | { t: 'gasto'; cat: Categoria } | { t: 'entrada' } | { t: 'estorno' }
  /** É uma conta fixa, salário ou contribuição que o app já previa. */ | { t: 'regra'; id: string; mes: Dia }
  /** É um lançamento que já está no app. */ | { t: 'existe'; id?: string }
  | { t: 'guardado'; meta?: string; inv?: string }
  /** Mexe no saldo, mas não é gasto nem entrada. */ | { t: 'movimento' }
  | { t: 'nada' };
export interface Item { linha: Linha; chave: string; destino: Destino; /** O que o app propôs, para aprender com a correção. */ proposto: Destino; grupo: 'novo' | 'confira' | 'ja'; motivo?: string; /** Já foi tratada em outra importação. */ antiga?: boolean }

const perto = (a: Dia, b: Dia, n: number) => Math.abs(a - b) <= n;
const contem = (a: string, b: string) => b.length > 2 && ` ${chaveDe(a)} `.includes(` ${chaveDe(b)} `);
const base = (a: Arquivo, l: Linha, cartao?: string) => `${a.tipo === 'conta' ? 'c' : `k${cartao}`}|${l.dia}|${l.centavos}|`;
export const chaveDaLinha = (a: Arquivo, l: Linha, cartao?: string) => `${base(a, l, cartao)}${chaveDe(l.nome)}${l.parcela ? `|${l.parcela.join('/')}` : ''}`;

/** Vencimento da fatura do arquivo: o que ele diz ou o das compras mais recentes. */
export function faturaDoArquivo(a: Arquivo, c: Cadastro, cartao: string): Dia | null {
  if (a.vence !== undefined) return a.vence;
  const k = c.cartoes.find(x => x.id === cartao), u = ultimaCompra(a);
  return k && u !== null ? vencimentoDaCompra(u, k) : null;
}

export function propor(doc: Documento, a: Arquivo, hoje: Dia, cartao?: string, vence: Dia | null = null): Item[] {
  const c = doc.cadastro, d = expandir(c, hoje + 15), e = calcular(c, hoje), usados = new Set<string>();
  // Marcas de importações anteriores: cada uma vale por uma linha só, porque duas compras iguais no mesmo dia existem.
  const marcas = new Map<string, number>(); for (const m of c.importados) marcas.set(m, (marcas.get(m) ?? 0) + 1);
  const linhas = a.linhas.map((linha, i) => ({ linha, i })).sort((x, y) => x.linha.dia - y.linha.dia || x.i - y.i).map(({ linha }) => {
    const chave = chaveDaLinha(a, linha, cartao), n = marcas.get(chave) ?? 0;
    if (n) marcas.set(chave, n - 1);
    return { linha, chave, antiga: n > 0 };
  });
  // Um lançamento que já veio do banco só pode ser a mesma linha: ele não serve de par para outra parecida.
  const doApp: { id: string; dia: Dia; centavos: number; desc: string; previsto?: boolean }[] = [
    ...c.compras.filter(x => !x.banco && x.vezes === 1 && x.via === a.tipo && (a.tipo === 'conta' || (cartaoDe(d, { ...x, tipo: 'gasto' } as Lancamento)?.id === cartao))).map(x => ({ ...x, centavos: -x.centavos })),
    ...(a.tipo === 'conta' ? c.extras.filter(x => !x.banco).map(x => ({ id: x.id, dia: x.recebidoEm ?? x.dia, centavos: x.centavos, desc: x.desc, previsto: x.recebidoEm === undefined })) : [])];
  const regras = d.lancamentos.filter(l => l.origem && (l.tipo === 'salario' || l.tipo === 'conta' || l.tipo === 'meta') && l.via === a.tipo && (a.tipo === 'conta' || cartaoDe(d, l)?.id === cartao));
  const parceladas = a.tipo === 'cartao' ? d.lancamentos.filter(l => l.tipo === 'gasto' && l.parcela && cartaoDe(d, l)?.id === cartao) : [];
  const faturas = e.eventos.filter(v => v.tipo === 'fatura');
  const escolhe = <T extends { id: string; dia: Dia }>(ls: T[], dia: Dia, ok: (x: T) => boolean) => ls.filter(x => !usados.has(x.id) && ok(x)).sort((x, y) => Math.abs(x.dia - dia) - Math.abs(y.dia - dia))[0];

  const decide = (l: Linha, chave: string): Omit<Item, 'linha' | 'chave' | 'proposto'> => {
    const esp = especie(l, a.tipo), sai = l.centavos < 0, v = Math.abs(l.centavos);
    if (esp === 'recebido' || esp === 'rotativo') return { grupo: 'ja', destino: { t: 'nada' }, motivo: esp === 'recebido' ? 'Pagamento da fatura. Já sai da conta no vencimento.' : 'Saldo da fatura anterior.' };
    const quase = [...marcas].find(([k, n]) => n > 0 && k !== chave && k.startsWith(base(a, l, cartao)) && !linhas.some(x => x.chave === k));
    if (quase) { marcas.set(quase[0], quase[1] - 1); return { grupo: 'confira', destino: { t: 'existe' }, motivo: 'Parece um que você já importou, com outro nome.' }; }
    if (esp === 'estorno') return { grupo: 'novo', destino: { t: a.tipo === 'cartao' ? 'estorno' : 'movimento' }, motivo: a.tipo === 'cartao' ? 'Estorno: diminui a fatura.' : 'Estorno: volta para o saldo, sem contar como entrada.' };
    if (esp === 'fatura') {
      const f = escolhe(faturas, l.dia, x => perto(x.dia, l.dia, 12));
      if (!f) return { grupo: 'confira', destino: { t: 'movimento' }, motivo: 'Pagamento de fatura que não está no app. Sai do saldo, sem contar como gasto.' };
      usados.add(f.id);
      return -f.centavos === v ? { grupo: 'ja', destino: { t: 'nada' }, motivo: 'Pagamento da fatura. As compras do cartão já contam.' } : { grupo: 'confira', destino: { t: 'nada' }, motivo: 'Pagamento da fatura. No app ela tem outro valor: importe também a fatura do cartão para acertar.' };
    }
    if (esp === 'guardar') return { grupo: 'novo', destino: { t: 'guardado' }, motivo: sai ? 'Vai para a reserva.' : 'Volta da reserva.' };
    if (l.parcela) {
      const p = escolhe(parceladas, l.dia, x => x.parcela![0] === l.parcela![0] && x.parcela![1] === l.parcela![1] && Math.abs(x.centavos - v) <= l.parcela![1] && (vence === null ? perto(x.dia, l.dia, 45) : mesmoMes(saiEm(d, x), vence)));
      if (p) { usados.add(p.id); return { grupo: 'ja', destino: { t: 'existe', id: p.origem }, motivo: `É a parcela ${l.parcela[0]} de ${p.desc}.` }; }
    }
    const regra = (x: Lancamento, grupo: Item['grupo'], motivo: string) => { usados.add(x.id); return { grupo, destino: { t: 'regra' as const, id: x.origem!, mes: +x.id.split(':').pop()! }, motivo }; };
    const serve = (x: Lancamento) => (x.tipo === 'salario') === !sai && !(l.parcela);
    const sei = lembrar(doc.aprendido, l.nome)?.regra, certo = escolhe(regras, l.dia, x => serve(x) && x.centavos === v && perto(x.dia, l.dia, 5));
    const igual = escolhe(doApp, l.dia, x => x.centavos === l.centavos && perto(x.dia, l.dia, x.previsto ? 10 : 3));
    // Entre uma conta prevista e um gasto escrito à mão com o mesmo valor, vale o mais próximo.
    if (certo && (!igual || Math.abs(certo.dia - l.dia) <= Math.abs(igual.dia - l.dia))) return regra(certo, 'ja', `É ${certo.desc}, que já estava previsto.`);
    if (igual && !l.parcela) { usados.add(igual.id); return { grupo: 'confira', destino: { t: 'existe', id: igual.id }, motivo: igual.previsto ? `É ${igual.desc}, que estava a receber?` : `Parece ${igual.desc}, que você já lançou.` }; }
    const nome = escolhe(regras, l.dia, x => serve(x) && perto(x.dia, l.dia, 12) && (sei === x.origem || contem(l.nome, x.desc) || (x.tipo === 'salario' && perto(x.dia, l.dia, 5) && Math.abs(x.centavos - v) <= x.centavos * .3)));
    if (nome) return regra(nome, 'confira', `Parece ${nome.desc}, com outro valor.`);
    return { grupo: 'novo', destino: sai ? { t: 'gasto', cat: lembrar(doc.aprendido, l.nome)?.cat ?? categoriaDe(l.nome) } : { t: 'entrada' } };
  };
  return linhas.map(({ linha, chave, antiga }) => {
    const r = antiga ? { grupo: 'ja' as const, destino: { t: 'nada' as const }, motivo: 'Já foi importado antes.', antiga: true } : decide(linha, chave);
    return { linha, chave, proposto: r.destino, ...r };
  });
}

/** Regras do app que podem ser esta linha, da data mais próxima para a mais distante. */
export function opcoesDeRegra(doc: Documento, a: Arquivo, l: Linha, hoje: Dia) {
  const vistos = new Set<string>();
  return expandir(doc.cadastro, hoje + 31).lancamentos.filter(x => x.origem && (l.centavos > 0 ? x.tipo === 'salario' : x.tipo === 'conta' || x.tipo === 'meta') && x.via === a.tipo && perto(x.dia, l.dia, 20))
    .sort((x, y) => Math.abs(x.dia - l.dia) - Math.abs(y.dia - l.dia)).filter(x => !vistos.has(x.origem!) && vistos.add(x.origem!)).map(x => ({ id: x.origem!, mes: +x.id.split(':').pop()!, desc: x.desc }));
}

export interface Resultado { doc: Documento; /** O histórico passou a começar neste dia. */ recuou?: Dia; antes: number; depois: number; /** Saldo do app no dia em que o banco declara o dele. */ noDia?: { dia: Dia; app: number; banco: number } }
export function aplicar(doc: Documento, a: Arquivo, itens: Item[], hoje: Dia, novoId: () => string, op: { cartao?: string; vence?: Dia | null; usarSaldo?: boolean } = {}): Resultado {
  let c = doc.cadastro, aprendido: Aprendido = doc.aprendido;
  const antes = saldoEm(calcular(c, hoje), hoje), k = c.cartoes.find(x => x.id === op.cartao), vence = op.vence ?? null, marcas: string[] = [];
  const compras = [...c.compras], extras = [...c.extras], guardados = [...c.guardados], ajustes = [...c.ajustes], acertos: NonNullable<NonNullable<typeof k>['acertos']> = [];
  for (const { linha: l, chave, destino: x, proposto, antiga } of itens) {
    if (!antiga) marcas.push(chave); else if (x.t === 'nada') continue;
    const v = Math.abs(l.centavos), id = novoId();
    if (x.t === 'gasto') {
      const n = l.parcela?.[0] ?? 1, vezes = l.parcela?.[1] ?? 1;
      if (a.tipo === 'conta') compras.push({ id, dia: l.dia, centavos: v, desc: l.nome, cat: x.cat, via: 'conta', vezes: 1, banco: true });
      else {
        // A parcela vem com a data da fatura atual ou com a da compra. Se é de antes desta fatura, é a da compra.
        const original = vence !== null && k && l.dia < fechamentoDa(somaMeses(vence, -1), k) - 3;
        compras.push({ id, dia: original ? l.dia : somaMeses(l.dia, 1 - n), centavos: v * vezes, desc: l.nome, cat: x.cat, via: 'cartao', cartao: op.cartao, vezes, banco: true, ...(vence !== null ? { fatura: somaMeses(vence, 1 - n) } : {}) });
      }
      if (proposto.t === 'gasto' && proposto.cat !== x.cat) aprendido = aprender(aprendido, { cat: proposto.cat, via: a.tipo }, { desc: l.nome, cat: x.cat, via: a.tipo });
    } else if (x.t === 'entrada') extras.push({ id, dia: l.dia, centavos: v, desc: l.nome, recebidoEm: l.dia, banco: true });
    else if (x.t === 'guardado') guardados.push({ id, dia: l.dia, centavos: -l.centavos, ...(x.meta ? { meta: x.meta } : {}), ...(x.inv !== undefined ? { inv: x.inv } : {}) });
    else if (x.t === 'movimento') ajustes.push({ id, dia: l.dia, centavos: l.centavos, desc: l.nome });
    else if (x.t === 'estorno' && k) { const dia = vence === null ? l.dia : diaNaFatura(vence, k, Math.max(l.dia, vence)) ?? l.dia; acertos.push({ id, dia, centavos: -v, desc: l.nome, banco: true }); }
    else if (x.t === 'existe' && x.id) {
      const i = compras.findIndex(q => q.id === x.id), j = extras.findIndex(q => q.id === x.id);
      if (i >= 0) compras[i] = { ...compras[i], banco: true, ...(a.tipo === 'cartao' && vence !== null && !l.parcela ? { fatura: vence } : {}) };
      if (j >= 0) extras[j] = { ...extras[j], banco: true, recebidoEm: extras[j].recebidoEm ?? l.dia };
    } else if (x.t === 'regra') {
      c = { ...c, regras: c.regras.map(r => r.id === x.id ? mudarSoNoMes(r, x.mes, { centavos: v, dia: l.dia }) : r) };
      const r = c.regras.find(q => q.id === x.id)!, ch = chaveDe(l.nome);
      if (!contem(l.nome, r.desc)) aprendido = { ...aprendido, [ch]: { ...aprendido[ch], regra: x.id } };
    }
  }
  // Com as compras da fatura no app, o valor que foi acertado à mão antes delas não faz mais falta.
  const cartoes = c.cartoes.map(x => x.id !== op.cartao || a.tipo !== 'cartao' ? x : { ...x, acertos: [...(x.acertos ?? []).filter(q => q.banco || vence === null || !mesmoMes(vencimentoDaCompra(q.dia, x), vence)), ...acertos] });
  c = { ...c, cartoes, compras, extras, guardados, ajustes, importados: [...c.importados, ...marcas] };

  let recuou: Dia | undefined;
  if (a.tipo === 'conta' && a.linhas.length) {
    const dias = a.linhas.map(l => l.dia), de = Math.min(a.de ?? Infinity, ...dias), ate = Math.max(a.ate ?? -Infinity, ...dias);
    // O extrato encosta no começo do uso: o histórico anda para trás e o saldo daquele dia em diante não muda.
    if (de < c.inicio && ate >= c.inicio - 1) {
      const novo = { ...c, inicio: de, saldoInicial: 0 }, corte = calcular(novo, hoje), reserva = c.reservaInicial - guardados.filter(g => !g.meta && g.inv === undefined && !g.fora && g.dia < c.inicio && g.dia >= de).reduce((s, g) => s + g.centavos, 0);
      recuou = de; c = { ...novo, saldoInicial: c.saldoInicial - saldoEm(corte, c.inicio - 1), reservaInicial: Math.max(0, reserva) };
    }
  }
  let e = calcular(c, hoje), noDia: Resultado['noDia'];
  if (a.saldo && a.saldo.dia >= c.inicio && a.saldo.dia <= hoje) {
    const app = saldoEm(e, a.saldo.dia); noDia = { dia: a.saldo.dia, app, banco: a.saldo.centavos };
    if (op.usarSaldo && app !== a.saldo.centavos) { c = { ...c, ajustes: [...c.ajustes, { id: novoId(), dia: a.saldo.dia, centavos: a.saldo.centavos - app }] }; e = calcular(c, hoje); }
  }
  return { doc: { ...doc, cadastro: c, aprendido }, ...(recuou !== undefined ? { recuou } : {}), antes, depois: saldoEm(e, hoje), ...(noDia ? { noDia } : {}) };
}
