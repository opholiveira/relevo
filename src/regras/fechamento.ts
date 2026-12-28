/** O mês contado em poucas cenas. Só números; as telas ficam em ui/Fechamento. */
import { fimDoMes, inicioDoMes, nomeDoMes, partes, somaMeses, type Dia } from './datas';
import { inteiro } from './dinheiro';
import * as frases from './frases';
import { agrupar, CATEGORIAS, resumo, saldoEm, type Categoria, type Estado, type Lancamento, type Mes } from './modelo';

const r = (c: number) => `${c < 0 ? '−' : ''}R$\u00a0${inteiro(Math.abs(c))}`;
const soma = (ls: { centavos: number }[]) => ls.reduce((s, l) => s + l.centavos, 0);

export interface Fechamento {
  m: Mes; antes: Mes | null;
  /** O saldo antes do primeiro dia e, depois, no fim de cada dia. */
  saldos: number[]; de: Dia;
  categorias: { nome: Categoria; centavos: number; antes: number | null }[];
  /** Compras do dia mais caro, da maior para a menor. */
  maiores: Lancamento[]; semCompra: number;
  /** O que já estava marcado para o mês seguinte quando este acabou. */
  seguinte: { mes: Dia; entra: number; contas: number; faturas: number; metas: number; sai: number };
}

export function fechamento(e: Estado, mes: Dia): Fechamento {
  const m = resumo(e, mes), fim = fimDoMes(mes), de = Math.max(mes, e.inicio);
  const anterior = somaMeses(mes, -1), a = anterior >= inicioDoMes(e.inicio) ? resumo(e, anterior) : null, antes = a?.completo && a.total ? a : null;
  const saldos = [de > e.inicio ? saldoEm(e, de - 1) : e.dados.saldoInicial];
  for (let d = de; d <= fim; d++) saldos.push(saldoEm(e, d));

  const c = agrupar(m), junto = CATEGORIAS.filter(n => m.categorias[n] && !c[n]);
  const categorias = CATEGORIAS.filter(n => c[n]).map(nome => ({ nome, centavos: c[nome],
    // "Outros" compara as mesmas categorias que foram juntadas neste mês.
    antes: antes && (nome === 'Outros' ? ['Outros' as const, ...junto] : [nome]).reduce((s, n) => s + antes.categorias[n], 0) })).sort((x, y) => y.centavos - x.centavos);

  const max = Math.max(...m.comprasPorDia), caro = mes + m.comprasPorDia.indexOf(max);
  const maiores = max ? m.lista.filter(l => l.dia === caro && !(l.parcela && l.parcela[0] > 1)).sort((x, y) => y.centavos - x.centavos) : [];

  const seg = somaMeses(mes, 1), ev = e.eventos.filter(v => v.dia >= seg && v.dia <= fimDoMes(seg));
  const sai = (t: string) => 0 - soma(ev.filter(v => v.tipo === t)), contas = sai('conta'), metas = sai('meta');
  const faturas = soma(ev.filter(v => v.tipo === 'fatura').flatMap(v => v.itens).filter(l => l.tipo !== 'gasto' || (l.compra ?? l.dia) <= fim));
  return { m, antes, saldos, de, categorias, maiores, semCompra: m.comprasPorDia.slice(m.desde).filter(v => !v).length,
    seguinte: { mes: seg, entra: soma(ev.filter(v => v.tipo === 'salario')), contas, faturas, metas, sai: contas + faturas + metas } };
}

export type Cena = 'saldo' | 'salario' | 'categorias' | 'dias' | 'seguinte';
/** Só as cenas que têm o que mostrar. */
export const cenas = (f: Fechamento): Cena[] => ([['saldo', true], ['salario', f.m.entrou > 0], ['categorias', f.m.total > 0], ['dias', f.maiores.length > 0], ['seguinte', f.seguinte.sai > 0]] as [Cena, boolean][]).filter(c => c[1]).map(c => c[0]);

export function titulo(f: Fechamento, c: Cena): string {
  const { m, saldos, seguinte: s } = f, fim = saldos[saldos.length - 1];
  if (c === 'saldo') return `Você fechou ${m.nome} com ${r(fim)}`;
  if (c === 'salario') return frases.salario(m);
  if (c === 'categorias') {
    const x = f.categorias[0], nome = x.nome === 'Outros' ? 'Outras coisas levaram' : x.nome === 'Compras' || x.nome === 'Restaurantes' ? `${x.nome} levaram` : `${x.nome} levou`;
    if (x.antes === null || !f.antes) return `${nome} ${r(x.centavos)}, a maior parte dos gastos`;
    const d = x.centavos - x.antes;
    return `${nome} ${r(x.centavos)}, ${Math.abs(d) < 100 ? 'o mesmo que' : `${r(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'} que`} em ${f.antes.nome}`;
  }
  if (c === 'dias') return frases.diasQuentes(m);
  return `${nomeDoMes(s.mes)[0].toUpperCase() + nomeDoMes(s.mes).slice(1)} já começa com ${r(s.sai)} para pagar`;
}

/** O mês que acabou e ainda não foi visto. Fica oferecido nos dez primeiros dias do mês seguinte. */
export function paraFechar(e: Estado, fechado?: Dia): Dia | null {
  const m = somaMeses(inicioDoMes(e.hoje), -1);
  if (partes(e.hoje).d > 10 || m < inicioDoMes(e.inicio) || (fechado ?? -Infinity) >= m) return null;
  return e.eventos.some(v => v.dia >= m && v.dia <= fimDoMes(m)) || resumo(e, m).total ? m : null;
}
