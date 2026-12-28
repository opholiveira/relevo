import { expect, it } from 'vitest';
import { dia } from '../src/regras/datas';
import { interpretar } from '../src/regras/interpretar';
const le = (t: string, h: number) => interpretar(t, h)!.dia;
it('gasto com dia escrito vai para a data mais próxima', () => {
  expect(le('aluguel 1900 dia 30', dia(2026, 12, 28))).toBe(dia(2026, 12, 30));
  expect(le('mercado 80 dia 30', dia(2027, 1, 2))).toBe(dia(2026, 12, 30));
  expect(le('mercado 80 dia 28', dia(2026, 12, 28))).toBe(dia(2026, 12, 28));
  expect(le('mercado 80 dia 20', dia(2026, 12, 28))).toBe(dia(2026, 12, 20));
  expect(le('ipva 900 10/01', dia(2026, 12, 28))).toBe(dia(2027, 1, 10));
  expect(le('mercado 80 28/12', dia(2027, 1, 2))).toBe(dia(2026, 12, 28));
});
it('o que já foi recebido nunca fica no futuro, e o que vai chegar nunca fica no passado', () => {
  expect(le('recebi 300 dia 30', dia(2026, 12, 28))).toBe(dia(2026, 11, 30));
  expect(le('receber 300 dia 27', dia(2026, 12, 28))).toBe(dia(2027, 1, 27));
});
