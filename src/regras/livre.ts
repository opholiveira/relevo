import type { Dia } from './datas';

export interface EntradaLivre {
  hoje: Dia;
  /** Saldo das contas do dia a dia no início de hoje. */
  saldo: number;
  minimo: number;
  /** Compromissos conhecidos, com sinal. Não inclui os gastos de hoje. */
  eventos: { dia: Dia; centavos: number }[];
  /** Tudo que já gastei hoje, com o dia em que o dinheiro sai da conta (no cartão, o da fatura). */
  gastosHoje: { dia: Dia; centavos: number }[];
  horizonte?: number;
}
export interface Livre {
  livre: number;
  limite: number;
  passou: number;
  /** Dia que limita o valor, e quantos dias há até ele, contando hoje. */
  diaLimite: Dia;
  dias: number;
  /** Quanto sobra acima do mínimo no dia que limita. */
  folga: number;
  falta: { dia: Dia; centavos: number } | null;
}

export function livreHoje({ hoje, saldo, minimo, eventos, gastosHoje, horizonte = 45 }: EntradaLivre): Livre {
  const porDia = new Array<number>(horizonte).fill(0);
  for (const e of eventos) {
    const i = e.dia - hoje;
    if (i >= 0 && i < horizonte) porDia[i] += e.centavos;
  }
  const gastoHoje = gastosHoje.reduce((s, g) => s + g.centavos, 0);
  const saidas = new Array<number>(horizonte).fill(0);
  for (const g of gastosHoje) if (g.dia >= hoje && g.dia - hoje < horizonte) saidas[g.dia - hoje] += g.centavos;
  let acumulado = saldo, jaSaiu = 0, cabe = true, limite = Infinity, melhor = 0, folga = 0;
  let falta: Livre['falta'] = null;
  porDia.forEach((v, i) => {
    acumulado += v;
    const sobra = acumulado - minimo;
    // O limite é do início do dia; o aviso de falta já considera o que gastei hoje.
    jaSaiu += saidas[i];
    if (sobra < 0) cabe = false;
    if (sobra - jaSaiu < 0 && !falta) falta = { dia: hoje + i, centavos: jaSaiu - sobra };
    const porDiaAteAqui = Math.floor(sobra / (i + 1));
    if (porDiaAteAqui < limite) { limite = porDiaAteAqui; melhor = i; folga = sobra; }
  });
  limite = !cabe ? 0 : Math.max(0, limite);
  return {
    limite, livre: Math.max(0, limite - gastoHoje), passou: Math.max(0, gastoHoje - limite),
    diaLimite: hoje + melhor, dias: melhor + 1, folga, falta,
  };
}
