/** Todo valor é um inteiro em centavos. */
const milhar = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function brl(c: number): string {
  const a = Math.abs(c);
  return `${c < 0 ? '−' : ''}${milhar(Math.floor(a / 100))},${String(a % 100).padStart(2, '0')}`;
}

/** Só a parte em reais, sem arredondar para cima. */
export function inteiro(c: number): string {
  const r = Math.floor(Math.abs(c) / 100);
  return `${c < 0 && r > 0 ? '−' : ''}${milhar(r)}`;
}

/** Lê um valor digitado. Aceita 1.234,56, 1234,5, 1234.56 e R$ 80. Sem certeza, devolve null. */
export function lerValor(texto: string): number | null {
  const t = texto.replace(/r\$|\s/gi, '').replace(/^[-−]/, '');
  const m = t.match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{0,2}))?$/) ?? t.match(/^(\d+)\.(\d{1,2})$/);
  if (!m) return null;
  const c = +m[1].replace(/\./g, '') * 100 + +(m[2] ?? '').padEnd(2, '0');
  return c <= 99_999_999_999 ? (/^\s*[-−]/.test(texto) ? -c : c) : null;
}

/** Divide em parcelas. Os centavos que sobram vão na primeira. */
export function dividir(total: number, vezes: number): number[] {
  const p = Math.floor(total / vezes);
  return Array.from({ length: vezes }, (_, i) => (i === 0 ? total - p * (vezes - 1) : p));
}
