export type Ponto = [number, number];

/** Inclinações de uma curva que passa por todos os pontos sem nunca passar do valor real. */
export function inclinacoes(p: Ponto[]): number[] {
  const n = p.length, d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  return p.map((_, i) => i === 0 ? d[0] ?? 0 : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
}

const c = (n: number) => n.toFixed(2);
export function caminho(p: Ponto[], continua = false): string {
  if (!p.length) return '';
  const m = inclinacoes(p);
  let s = `${continua ? 'L' : 'M'}${c(p[0][0])} ${c(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    s += `C${c(p[i][0] + h)} ${c(p[i][1] + m[i] * h)} ${c(p[i + 1][0] - h)} ${c(p[i + 1][1] - m[i + 1] * h)} ${c(p[i + 1][0])} ${c(p[i + 1][1])}`;
  }
  return s;
}
export function area(topo: Ponto[], base: Ponto[]): string {
  return `${caminho(topo)}${caminho([...base].reverse(), true)}Z`;
}
/** Altura da mesma curva em um ponto qualquer entre dois dias. */
export function alturaEm(p: Ponto[], m: number[], i: number): number {
  if (p.length < 2) return p[0]?.[1] ?? 0;
  const k = Math.max(0, Math.min(p.length - 2, Math.floor(i))), t = Math.max(0, Math.min(1, i - k)), h = p[k + 1][0] - p[k][0];
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p[k][1] + (t3 - 2 * t2 + t) * h * m[k] + (3 * t2 - 2 * t3) * p[k + 1][1] + (t3 - t2) * h * m[k + 1];
}
