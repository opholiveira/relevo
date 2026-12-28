/** O formato do que fica guardado no iPhone e dentro do backup. */
import type { Cadastro } from '../regras/cadastro';
import type { Dia } from '../regras/datas';
import type { Colunas } from '../importar/leitura';
import type { Aprendido } from '../regras/interpretar';

export const VERSAO = 2;
export interface Documento { versao: number; cadastro: Cadastro; aprendido: Aprendido; ultimoBackup: Dia | null; /** Último mês cujo fechamento foi visto ou dispensado. */ fechado?: Dia;
  /** Colunas que a pessoa corrigiu, por cabeçalho de CSV. */ colunas?: Record<string, Colunas> }

export class DadosInvalidos extends Error {}
export class VersaoNova extends Error {}

/**
 * Uma função por mudança de formato: MIGRACOES[1] leva da versão 1 para a 2, e assim por diante.
 * Nunca mude nem apague uma migração já publicada, e teste cada uma com dados da versão antiga.
 */
const MIGRACOES: Record<number, (d: any) => any> = {
  // 2: metas, dinheiro guardado e marcas de importação.
  1: d => ({ ...d, cadastro: { ...d.cadastro, metas: [], guardados: [], importados: [] } }),
};

export function abrirDocumento(x: unknown, migracoes = MIGRACOES, versao = VERSAO): Documento {
  let d = x as any;
  if (!d || typeof d !== 'object' || !Number.isInteger(d.versao) || d.versao < 1) throw new DadosInvalidos('sem versão');
  if (d.versao > versao) throw new VersaoNova();
  while (d.versao < versao) {
    const m = migracoes[d.versao];
    if (!m) throw new DadosInvalidos(`sem migração da versão ${d.versao}`);
    d = { ...m(structuredClone(d)), versao: d.versao + 1 };
  }
  validar(d);
  return d;
}

/** Confere cada campo. Melhor recusar um arquivo do que abrir um saldo errado. */
function validar(d: any): asserts d is Documento {
  const exige = (ok: unknown, onde: string) => { if (!ok) throw new DadosInvalidos(onde); };
  const int = (v: unknown, o: string) => exige(Number.isSafeInteger(v), o);
  const txt = (v: unknown, o: string) => exige(typeof v === 'string', o);
  const obj = (v: unknown, o: string) => exige(v && typeof v === 'object' && !Array.isArray(v), o);
  const lista = (v: unknown, o: string, f: (x: any) => void) => { exige(Array.isArray(v), o); (v as any[]).forEach(x => { obj(x, o); f(x); }); };
  const um = (v: unknown, op: string[], o: string) => exige(op.includes(v as string), o);
  const CATS = ['Mercado', 'Compras', 'Restaurantes', 'Transporte', 'Lazer', 'Outros'], VIAS = ['conta', 'cartao'];
  const ids = new Set<string>(), id = (x: any, o: string) => { txt(x.id, o); exige(!ids.has(x.id), `${o} repetido`); ids.add(x.id); };
  const mais = (v: unknown, o: string) => { int(v, o); exige((v as number) > 0, o); };
  const c = d.cadastro;
  obj(c, 'cadastro'); int(c.inicio, 'inicio'); int(c.saldoInicial, 'saldoInicial'); int(c.reservaInicial, 'reservaInicial');
  lista(c.cartoes, 'cartoes', x => { id(x, 'cartoes'); txt(x.nome, 'cartoes'); int(x.limite, 'cartoes'); for (const n of [x.fecha, x.vence]) { int(n, 'cartoes'); exige(n >= 1 && n <= 31, 'cartoes'); }
    if (x.encerrado !== undefined) exige(typeof x.encerrado === 'boolean', 'cartoes');
    if (x.acertos !== undefined) lista(x.acertos, 'acertos', a => { id(a, 'acertos'); int(a.dia, 'acertos'); int(a.centavos, 'acertos'); });
  });
  lista(c.regras, 'regras', x => {
    id(x, 'regras'); txt(x.desc, 'regras'); um(x.tipo, ['salario', 'conta', 'meta'], 'regras'); int(x.desde, 'regras');
    if (x.ate !== undefined) int(x.ate, 'regras'); if (x.total !== undefined) int(x.total, 'regras');
    if (x.via !== undefined) um(x.via, VIAS, 'regras'); if (x.cat !== undefined) um(x.cat, CATS, 'regras'); if (x.cartao !== undefined) txt(x.cartao, 'regras');
    obj(x.quando, 'regras'); um(x.quando.tipo, ['dia', 'util'], 'regras'); int(x.quando.n, 'regras'); exige(x.quando.n >= 1 && x.quando.n <= 31, 'regras');
    lista(x.valores, 'regras', v => { int(v.mes, 'regras'); int(v.centavos, 'regras'); }); exige(x.valores.length, 'regras');
    if (x.so !== undefined) { obj(x.so, 'regras'); for (const [k, v] of Object.entries<any>(x.so)) { int(+k, 'regras'); if (v !== null) { obj(v, 'regras'); if (v.centavos !== undefined) int(v.centavos, 'regras'); if (v.dia !== undefined) int(v.dia, 'regras'); } } }
  });
  lista(c.compras, 'compras', x => { id(x, 'compras'); int(x.dia, 'compras'); mais(x.centavos, 'compras'); txt(x.desc, 'compras'); um(x.cat, CATS, 'compras'); um(x.via, VIAS, 'compras'); mais(x.vezes, 'compras'); exige(x.vezes <= 99, 'compras'); if (x.cartao !== undefined) txt(x.cartao, 'compras'); });
  lista(c.extras, 'extras', x => { id(x, 'extras'); int(x.dia, 'extras'); mais(x.centavos, 'extras'); txt(x.desc, 'extras'); if (x.recebidoEm !== undefined) int(x.recebidoEm, 'extras'); });
  lista(c.ajustes, 'ajustes', x => { id(x, 'ajustes'); int(x.dia, 'ajustes'); int(x.centavos, 'ajustes'); });
  lista(c.investimentos, 'investimentos', x => { int(x.dia, 'investimentos'); int(x.centavos, 'investimentos'); });
  lista(c.metas, 'metas', x => { id(x, 'metas'); txt(x.nome, 'metas'); mais(x.alvo, 'metas'); if (x.prazo !== undefined) int(x.prazo, 'metas'); });
  lista(c.guardados, 'guardados', x => { id(x, 'guardados'); int(x.dia, 'guardados'); int(x.centavos, 'guardados'); for (const k of [x.meta, x.inv]) if (k !== undefined) txt(k, 'guardados'); });
  exige(Array.isArray(c.importados), 'importados'); c.importados.forEach((x: unknown) => txt(x, 'importados'));
  for (const x of c.regras) if (x.meta !== undefined) txt(x.meta, 'regras');
  for (const x of c.compras) if (x.fatura !== undefined) int(x.fatura, 'compras');
  for (const x of c.investimentos) if (x.nome !== undefined) txt(x.nome, 'investimentos');
  for (const x of c.ajustes) if (x.desc !== undefined) txt(x.desc, 'ajustes');
  if (d.colunas !== undefined) { obj(d.colunas, 'colunas'); for (const v of Object.values<any>(d.colunas)) { obj(v, 'colunas'); for (const k of ['dia', 'valor', 'desc']) int(v[k], 'colunas'); um(v.tipo, VIAS, 'colunas'); } }
  obj(d.aprendido, 'aprendido');
  for (const v of Object.values<any>(d.aprendido)) { obj(v, 'aprendido'); if (v.cat !== undefined) um(v.cat, CATS, 'aprendido'); if (v.via !== undefined) um(v.via, VIAS, 'aprendido'); if (v.regra !== undefined) txt(v.regra, 'aprendido'); }
  if (d.fechado !== undefined) int(d.fechado, 'fechado');
  if (d.ultimoBackup !== null) int(d.ultimoBackup, 'ultimoBackup');
}
export const comCadastro = (cadastro: Cadastro): Documento => ({ versao: VERSAO, cadastro, aprendido: {}, ultimoBackup: null });
