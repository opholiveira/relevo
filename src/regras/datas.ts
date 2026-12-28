/** Um dia é um inteiro (dias desde 1970). Sem horas, não existe erro de fuso. */
export type Dia = number;

const MS = 86_400_000;
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export const dia = (a: number, m: number, d: number): Dia => Date.UTC(a, m - 1, d) / MS;

export function partes(n: Dia) {
  const t = new Date(n * MS);
  return { a: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), sem: t.getUTCDay() };
}

/** Lê a data no relógio local do aparelho. */
export const hojeLocal = (agora = new Date()): Dia => dia(agora.getFullYear(), agora.getMonth() + 1, agora.getDate());

/** Dia d do mês; se o mês for curto, usa o último dia. Aceita m fora de 1 a 12. */
export function noMes(a: number, m: number, d: number): Dia {
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return dia(a, m, Math.min(d, ultimo));
}

export function somaMeses(n: Dia, meses: number): Dia {
  const p = partes(n);
  return noMes(p.a, p.m + meses, p.d);
}
export const inicioDoMes = (n: Dia): Dia => n - partes(n).d + 1;
export const fimDoMes = (n: Dia): Dia => { const p = partes(n); return noMes(p.a, p.m, 31); };

function pascoa(a: number): Dia {
  const c = Math.floor(a / 100), g = a % 19, k = Math.floor((c - 17) / 25);
  let i = (c - Math.floor(c / 4) - Math.floor((c - k) / 3) + 19 * g + 15) % 30;
  i -= Math.floor(i / 28) * (1 - Math.floor(i / 28) * Math.floor(29 / (i + 1)) * Math.floor((21 - g) / 11));
  const j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7;
  const l = i - j, m = 3 + Math.floor((l + 40) / 44);
  return dia(a, m, l + 28 - 31 * Math.floor(m / 4));
}

const FIXOS = new Set(['1-1', '4-21', '5-1', '9-7', '10-12', '11-2', '11-15', '11-20', '12-25']);
export function feriado(n: Dia): boolean {
  const p = partes(n);
  return FIXOS.has(`${p.m}-${p.d}`) || n === pascoa(p.a) - 2;
}

/** N-ésimo dia útil do mês, de segunda a sexta, sem feriados nacionais. Se o mês não tiver tantos, o último. */
export function diaUtil(a: number, m: number, n: number): Dia {
  const fim = noMes(a, m, 31);
  let falta = n, ultimo = fim;
  for (let d = noMes(a, m, 1); d <= fim; d++) {
    const s = partes(d).sem;
    if (s === 0 || s === 6 || feriado(d)) continue;
    ultimo = d;
    if (--falta === 0) break;
  }
  return ultimo;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');
export const paraIso = (n: Dia) => { const p = partes(n); return `${p.a}-${doisDigitos(p.m)}-${doisDigitos(p.d)}`; };
export function deIso(t: string): Dia | null {
  const m = t.match(/^(\d{4})-(\d\d)-(\d\d)$/);
  if (!m) return null;
  const d = dia(+m[1], +m[2], +m[3]);
  return paraIso(d) === t ? d : null;
}

export function porExtenso(n: Dia): string {
  const p = partes(n);
  return `${p.d === 1 ? '1º' : p.d} de ${MESES[p.m - 1]}`;
}
export const nomeDoMes = (n: Dia) => MESES[partes(n).m - 1];
export const diaDaSemana = (n: Dia) => SEMANA[partes(n).sem];
