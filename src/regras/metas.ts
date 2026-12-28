/** Reserva, metas e investimentos: quanto há, quanto falta e quando chega. */
import { guardarPorMes, ocorrencias, proxima, quandoChega, type Cadastro, type Guardado, type Meta, type Quando, type Regra } from './cadastro';
import type { Dia } from './datas';
import { guardadoEm, type Estado } from './modelo';

const soma = (ls: { centavos: number }[]) => ls.reduce((s, l) => s + l.centavos, 0);
const daMeta = (c: Cadastro, meta?: string) => c.regras.filter(r => r.tipo === 'meta' && r.meta === meta);
/** A contribuição que ainda vai acontecer, se houver. */
export const contribuicao = (c: Cadastro, hoje: Dia, meta?: string): Regra | undefined => daMeta(c, meta).find(r => proxima(r, hoje));

/**
 * Faz cada contribuição parar quando a meta estiver completa. O que já foi guardado nunca muda;
 * só o que falta é refeito, por exemplo depois de um depósito fora de hora.
 */
export function acertarMetas(c: Cadastro, hoje: Dia): Cadastro {
  if (!c.metas.length) return c;
  const totais = new Map<string, number>();
  for (const m of c.metas) {
    const rs = daMeta(c, m.id), feito = rs.map(r => soma(ocorrencias(r, hoje).filter(l => l.dia >= c.inicio)));
    let falta = Math.max(0, m.alvo - feito.reduce((a, b) => a + b, 0) - soma(c.guardados.filter(g => g.meta === m.id && g.inv === undefined)));
    rs.forEach(r => {
      // Uma contribuição que já completou não volta sozinha: isso criaria meses que não aconteceram.
      const antes = soma(ocorrencias(r, hoje)), ativa = (r.ate === undefined || r.ate > hoje) && (r.total === undefined || antes < r.total);
      totais.set(r.id, antes + (ativa ? falta : 0));
      if (ativa) falta = 0;
    });
  }
  return { ...c, regras: c.regras.map(r => totais.has(r.id) && r.total !== totais.get(r.id) ? { ...r, total: totais.get(r.id)! } : r) };
}

export interface Andamento { meta: Meta; tem: number; falta: number; porMes: number; regra?: Regra; /** Quando completa, no ritmo de hoje. */ chega: Dia | null; /** Quanto guardar por mês para chegar no prazo. */ precisa: number | null }
export function andamento(c: Cadastro, e: Estado, meta: Meta): Andamento {
  const tem = guardadoEm(e, e.hoje, meta.id), falta = Math.max(0, meta.alvo - tem), regra = contribuicao(c, e.hoje, meta.id), porMes = regra ? valorDe(regra) : 0, quando: Quando = regra?.quando ?? { tipo: 'dia', n: 5 };
  return { meta, tem, falta, porMes, regra, chega: regra || !falta ? quandoChega(falta, porMes, quando, e.hoje) : null, precisa: meta.prazo === undefined ? null : guardarPorMes(falta, quando, e.hoje, meta.prazo) };
}
export const valorDe = (r: Regra) => r.valores[r.valores.length - 1].centavos;

/** O que é informado pela primeira vez já existia antes do app: vale desde o começo e não aparece como crescimento. */
export function corrigirGuardado(c: Cadastro, e: Estado, valor: number, id: string, meta?: string): Cadastro {
  const dif = valor - guardadoEm(e, e.hoje, meta), nunca = !(meta ? 0 : c.reservaInicial) && !daMeta(c, meta).some(r => ocorrencias(r, e.hoje).length) && !c.guardados.some(g => g.meta === meta && g.inv === undefined);
  if (!dif) return c;
  if (nunca && !meta) return { ...c, reservaInicial: valor };
  return { ...c, guardados: [...c.guardados, { id, dia: nunca ? c.inicio : e.hoje, centavos: dif, fora: true, ...(meta ? { meta } : {}) }] };
}
export function informarInvestimento(c: Cadastro, nome: string, valor: number, hoje: Dia): Cadastro {
  const novo = !c.investimentos.some(x => (x.nome ?? '') === nome) && !c.guardados.some(g => g.inv === nome), dia = novo ? c.inicio : hoje;
  return { ...c, investimentos: [...c.investimentos.filter(x => !((x.nome ?? '') === nome && x.dia === dia)), { dia, centavos: valor, ...(nome ? { nome } : {}) }] };
}
export const renomearInvestimento = (c: Cadastro, de: string, para: string): Cadastro => ({ ...c,
  investimentos: c.investimentos.map(x => (x.nome ?? '') === de ? { ...x, nome: para } : x), guardados: c.guardados.map(g => g.inv === de ? { ...g, inv: para } : g) });
/** Tira a meta. O dinheiro dela continua seu: passa para a reserva. */
export function tirarMeta(c: Cadastro, id: string, hoje: Dia): Cadastro {
  const solta = <T extends { meta?: string }>(x: T): T => { if (x.meta !== id) return x; const { meta: _, ...r } = x; return r as T; };
  return { ...c, metas: c.metas.filter(m => m.id !== id), guardados: c.guardados.map(solta), regras: c.regras.flatMap(r => {
    if (r.meta !== id) return [r];
    const feito = ocorrencias(r, hoje); return feito.length ? [{ ...solta(r), ate: Math.min(r.ate ?? hoje, hoje) }] : [];
  }) };
}
export const mover = (c: Cadastro, g: Guardado): Cadastro => ({ ...c, guardados: [...c.guardados, g] });
