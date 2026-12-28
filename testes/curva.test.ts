import { expect, it } from 'vitest';
import { alturaEm, inclinacoes, type Ponto } from '../src/graficos/curva';

it('a curva passa pelos valores exatos e nunca os ultrapassa', () => {
  const p: Ponto[] = [3000, 3000, 1500, 1500, 5500, 5040, 5040].map((v, i) => [i * 19, v]);
  const m = inclinacoes(p);
  p.forEach((q, i) => expect(alturaEm(p, m, i)).toBeCloseTo(q[1], 6));
  for (let i = 0; i < p.length - 1; i++) for (let t = 0; t <= 1; t += .05) {
    const v = alturaEm(p, m, i + t), lo = Math.min(p[i][1], p[i + 1][1]), hi = Math.max(p[i][1], p[i + 1][1]);
    expect(v).toBeGreaterThanOrEqual(lo - 1e-6); expect(v).toBeLessThanOrEqual(hi + 1e-6);
  }
});
it('com um dia só, a curva não quebra', () => { expect(alturaEm([[4, 7]], [0], 0)).toBe(7); expect(alturaEm([], [], 0)).toBe(0); });
