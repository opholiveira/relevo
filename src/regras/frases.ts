import { fimDoMes, nomeDoMes, partes, porExtenso, somaMeses, type Dia } from './datas';
import { brl, inteiro } from './dinheiro';
import type { Estado, Mes } from './modelo';

const r = (c: number) => `R$\u00a0${inteiro(c)}`;
const acumulado = (m: Mes, ate: number) => m.porDia.slice(0, ate).reduce((a, b) => a + b, 0);

export function salario(m: Mes): string {
  if (!m.entrou) return m.atual ? 'O salário deste mês ainda não caiu' : `Nada entrou em ${m.nome}`;
  if (m.sobra < 0) return m.atual ? `Vão faltar ${r(-m.sobra)} no mês` : `Saíram ${r(-m.sobra)} a mais do que entrou`;
  return `De ${r(m.entrou)}, ${m.atual ? 'devem sobrar' : 'sobraram'} ${r(m.sobra)}`;
}
export function ritmo(m: Mes, antes: Mes | null): string {
  if (!m.total) return `Nenhum gasto em ${m.nome}`;
  if (!antes?.total) return `Você gastou ${r(m.total)} em ${m.nome}`;
  const dif = m.total - acumulado(antes, m.atual ? m.ate : antes.diasNoMes);
  if (Math.abs(dif) < 100) return `Você gastou o mesmo que em ${antes.nome}`;
  return `Você gastou ${r(Math.abs(dif))} a\u00a0${dif > 0 ? 'mais' : 'menos'} que em ${antes.nome}`;
}
export function categorias(m: Mes): string {
  const [c, v] = Object.entries(m.categorias).sort((a, b) => b[1] - a[1])[0];
  return m.total ? `${Math.round(v / m.total * 100)}% dos gastos foram em ${c === 'Outros' ? 'outras coisas' : c.toLowerCase()}` : `Nenhum gasto em ${m.nome}`;
}
export function diasQuentes(m: Mes): string {
  const maior = Math.max(...m.comprasPorDia);
  return maior ? `${porExtenso(m.chave + m.comprasPorDia.indexOf(maior))} foi o dia mais caro` : `Nenhum gasto em ${m.nome}`;
}
export function parcelas(m: Mes): string {
  const u = m.parcelas[m.parcelas.length - 1];
  return u ? `As parcelas acabam em ${nomeDoMes(u.mes)}` : 'Nenhuma parcela pela frente';
}
export const liquido = (p: Mes['patrimonio'][number]) => p.contas + p.reserva + p.investimentos - p.divida;
export function patrimonio(m: Mes): string {
  const p = m.patrimonio, fim = p[p.length - 1];
  if (p.length < 2) return `Seu patrimônio é de ${r(liquido(fim))}`;
  const dif = liquido(fim) - liquido(p[0]);
  return `Seu patrimônio ${dif < 0 ? 'caiu' : 'subiu'} ${r(Math.abs(dif))} desde ${nomeDoMes(p[0].mes)}`;
}

/** Uma frase que explica a conta do "livre para hoje". */
export function explicar(e: Estado): string {
  const l = e.livre;
  if (l.falta) return `Com o que já está marcado, seu saldo fica R$ ${brl(l.falta.centavos)} abaixo do mínimo em ${porExtenso(l.falta.dia)}.`;
  const gasto = l.limite - l.livre + l.passou;
  return `Até ${porExtenso(l.diaLimite)} sobram R$ ${brl(l.folga)} acima do mínimo, para ${l.dias} ${l.dias === 1 ? 'dia' : 'dias'}: R$ ${brl(l.limite)} por dia${gasto > 0 ? `, menos R$ ${brl(gasto)} já gastos hoje` : ''}.`;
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
