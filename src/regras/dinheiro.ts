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

/** Divide em parcelas. Os centavos que sobram vão na primeira. */
export function dividir(total: number, vezes: number): number[] {
  const p = Math.floor(total / vezes);
  return Array.from({ length: vezes }, (_, i) => (i === 0 ? total - p * (vezes - 1) : p));
}
