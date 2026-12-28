import { fimDoMes, nomeDoMes, partes, porExtenso, somaMeses, type Dia } from './datas';
import { inteiro } from './dinheiro';
import { agrupar, type Mes } from './modelo';

const r = (c: number) => `R$\u00a0${inteiro(c)}`;
const acumulado = (m: Mes, ate: number) => m.porDia.slice(0, ate).reduce((a, b) => a + b, 0);

export function salario(m: Mes): string {
  // O mês atual já conta o que está marcado até o fim dele, mas não os gastos que ainda vão acontecer.
  if (!m.entrou) return m.sobra ? `${m.completo ? `Em ${m.nome}` : `Desde o dia ${m.desde + 1}`}, ${m.atual ? 'saem' : 'saíram'} ${r(-m.sobra)} e nada ${m.atual ? 'entra' : 'entrou'}` : `Nada entrou nem saiu em ${m.nome}`;
  if (m.sobra < 0) return m.atual ? `Em ${m.nome}, saem ${r(-m.sobra)} a mais do que entra` : `Saíram ${r(-m.sobra)} a mais do que entrou`;
  return `De ${r(m.entrou)}, ${m.atual ? 'restam' : 'sobraram'} ${r(m.sobra)}`;
}
export function ritmo(m: Mes, antes: Mes | null): string {
  if (!m.total) return `Nenhum gasto em ${m.nome}`;
  // Um mês que começou pela metade não serve de comparação.
  if (!antes?.total || !antes.completo) return `Você gastou ${r(m.total)} em ${m.nome}`;
  const dif = m.total - acumulado(antes, m.atual ? m.ate : antes.diasNoMes);
  if (Math.abs(dif) < 100) return `Você gastou o mesmo que em ${antes.nome}`;
  return `Você gastou ${r(Math.abs(dif))} a\u00a0${dif > 0 ? 'mais' : 'menos'} que em ${antes.nome}`;
}
export function categorias(m: Mes): string {
  const [c, v] = Object.entries(agrupar(m)).sort((a, b) => b[1] - a[1])[0];
  const p = Math.round(v / m.total * 100);
  return m.total ? `${p === 100 ? 'Todos os' : `${p}% dos`} gastos foram em ${c === 'Outros' ? 'outras coisas' : c.toLowerCase()}` : `Nenhum gasto em ${m.nome}`;
}
export function diasQuentes(m: Mes): string {
  const maior = Math.max(...m.comprasPorDia);
  return maior ? `${porExtenso(m.chave + m.comprasPorDia.indexOf(maior))} foi o dia mais caro` : `Nenhum gasto em ${m.nome}`;
}
export function parcelas(m: Mes): string {
  const u = m.parcelas[m.parcelas.length - 1];
  return u ? `As parcelas acabam em ${nomeDoMes(u.mes)}${u.mes >= somaMeses(m.chave, 12) ? ` de ${partes(u.mes).a}` : ''}` : 'Nenhuma parcela pela frente';
}
export const liquido = (p: Mes['patrimonio'][number]) => p.contas + p.reserva + p.metas + p.investimentos - p.divida;
export function patrimonio(m: Mes): string {
  const p = m.patrimonio, fim = p[p.length - 1];
  if (liquido(fim) < 0) return `Você deve ${r(-liquido(fim))} a mais do que tem`;
  if (p.length < 2) return `Seu patrimônio é de ${r(liquido(fim))}`;
  const dif = liquido(fim) - liquido(p[0]);
  return `Seu patrimônio ${dif < 0 ? 'caiu' : 'subiu'} ${r(Math.abs(dif))} desde ${nomeDoMes(p[0].mes)}`;
}

export function quando(d: Dia, hoje: Dia): string {
  if (d === hoje) return 'hoje';
  if (d === hoje + 1) return 'amanhã';
  if (d === hoje - 1) return 'ontem';
  return d > hoje && d - hoje < 7 ? `em ${d - hoje} dias` : porExtenso(d);
}
export const rotuloDoMes = (m: Dia, hoje: Dia) => {
  const n = nomeDoMes(m), p = partes(m);
  return n[0].toUpperCase() + n.slice(1) + (fimDoMes(m) < somaMeses(hoje, -11) ? ` ${p.a}` : '');
};
