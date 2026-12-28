import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import { COR } from '../graficos/painel';
import { deIso, paraIso, type Dia } from '../regras/datas';
import { brl } from '../regras/dinheiro';
import { CATEGORIAS, type Categoria } from '../regras/modelo';
import type { Quando } from '../regras/cadastro';

export function Campo({ rotulo, nota, erro, children }: { rotulo: string; nota?: ComponentChildren; erro?: string | null; children: (id: string) => ComponentChildren }) {
  const id = useId();
  return <div class="linha-campo"><label for={id}>{rotulo}</label>{children(id)}{erro ? <p class="erro" role="alert">{erro}</p> : nota && <p class="nota-campo">{nota}</p>}</div>;
}
export const textoDoValor = (c: number) => brl(Math.abs(c));
export const Valor = ({ id, valor, mudar, foco, menos }: { id: string; valor: string; mudar: (t: string) => void; foco?: boolean; menos?: boolean }) => (
  <div class="entrada valor"><span>{menos ? '− ' : ''}R$</span><input id={id} inputmode="decimal" value={valor} placeholder="0,00" autocomplete="off" maxLength={16} autoFocus={foco} onInput={e => mudar(e.currentTarget.value)} onFocus={e => e.currentTarget.select()} /></div>
);
export const Texto = ({ id, valor, mudar, max = 60, dica }: { id: string; valor: string; mudar: (t: string) => void; max?: number; dica?: string }) => (
  <div class="entrada"><input id={id} value={valor} maxLength={max} placeholder={dica} autocomplete="off" onInput={e => mudar(e.currentTarget.value)} /></div>
);
export const DataDe = ({ id, valor, mudar }: { id: string; valor: Dia; mudar: (d: Dia) => void }) => (
  <div class="entrada"><input id={id} type="date" value={paraIso(valor)} onInput={e => { const d = deIso(e.currentTarget.value); if (d !== null) mudar(d); }} /></div>
);
export function Segmentos<T extends string>({ rotulo, opcoes, valor, mudar }: { rotulo: string; opcoes: readonly (readonly [T, string])[]; valor: T; mudar: (v: T) => void }) {
  return <div class="segmentos" role="group" aria-label={rotulo}>{opcoes.map(([v, t]) => <button type="button" key={v} aria-pressed={v === valor} class={v === valor ? 'on' : ''} onClick={() => mudar(v)}>{t}</button>)}</div>;
}
export const Categorias = ({ valor, mudar }: { valor: Categoria; mudar: (c: Categoria) => void }) => (
  <div class="opcoes" role="group" aria-label="Categoria">{CATEGORIAS.map(c => <button type="button" key={c} aria-pressed={c === valor} class={c === valor ? 'on' : ''} onPointerDown={e => e.preventDefault()} onClick={() => mudar(c)}><i style={{ background: COR[c][0] }} />{c}</button>)}</div>
);
export function Vezes({ valor, mudar }: { valor: number; mudar: (n: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // Abre com a opção escolhida à vista.
  useLayoutEffect(() => { const c = ref.current!, b = c.querySelector<HTMLElement>('.on'); if (b) c.scrollLeft = b.offsetLeft - c.offsetLeft - (c.clientWidth - b.offsetWidth) / 2; }, []);
  return <div class="opcoes rola" role="group" aria-label="Parcelas" ref={ref}>{[...new Set([...Array.from({ length: 12 }, (_, i) => i + 1), 18, 24, valor])].sort((a, b) => a - b).map(n => <button type="button" key={n} aria-pressed={n === valor} class={n === valor ? 'on' : ''} onPointerDown={e => e.preventDefault()} onClick={() => mudar(n)}>{n === 1 ? 'À vista' : `${n}x`}</button>)}</div>;
}
/** O dia vai como texto enquanto a pessoa digita. */
export interface DiaDigitado { tipo: Quando['tipo']; n: string }
export function lerQuando(q: DiaDigitado): Quando | null {
  const n = /^\d{1,2}$/.test(q.n) ? +q.n : 0;
  return n >= 1 && n <= (q.tipo === 'dia' ? 31 : 22) ? { tipo: q.tipo, n } : null;
}
export const DiaDoMes = ({ id, valor, mudar, rotulo }: { id: string; valor: string; mudar: (t: string) => void; rotulo?: string }) => (
  <div class="entrada dia"><input id={id} inputmode="numeric" value={valor} maxLength={2} placeholder="00" autocomplete="off" onInput={e => mudar(e.currentTarget.value.replace(/\D/g, ''))} onFocus={e => e.currentTarget.select()} />{rotulo && <span>{rotulo}</span>}</div>
);
export const Pagamento = ({ id, valor, mudar }: { id: string; valor: DiaDigitado; mudar: (q: DiaDigitado) => void }) => (
  <div class="dupla"><DiaDoMes id={id} valor={valor.n} mudar={n => mudar({ ...valor, n })} />
    <Segmentos rotulo="Tipo de dia" opcoes={[['dia', 'Dia do mês'], ['util', 'Dia útil']] as const} valor={valor.tipo} mudar={tipo => mudar({ ...valor, tipo })} /></div>
);
