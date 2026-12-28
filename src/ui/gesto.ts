import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

export const reduzMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Leva os números de um estado ao outro. Todos os gráficos se movem por aqui,
 * então a entrada do Painel e a troca de mês são o mesmo movimento.
 */
export function useTransicao(alvo: number[], ms = 650, atraso = 0, deZero = false): number[] {
  const chave = alvo.join();
  const atual = useRef<number[]>(deZero && !reduzMovimento() ? alvo.map(() => 0) : alvo);
  const [, pinta] = useState(0);
  useEffect(() => {
    const de = alvo.map((_, i) => atual.current[i] ?? 0);
    if (de.every((v, i) => v === alvo[i])) { atual.current = alvo; return; }
    if (reduzMovimento()) { atual.current = alvo; pinta(n => n + 1); return; }
    let id = 0;
    const t0 = performance.now() + atraso;
    const passo = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / ms)), k = 1 - (1 - p) ** 4;
      atual.current = p === 1 ? alvo : alvo.map((v, i) => de[i] + (v - de[i]) * k);
      pinta(n => n + 1);
      if (p < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [chave]);
  return alvo.map((_, i) => atual.current[i] ?? 0);
}

interface Toque { aoPassar?: (x: number, y: number) => void; aoSoltar?: () => void; aoTocar?: (x: number, y: number) => void }

/** Deslizar na horizontal lê valores; tocar abre. A rolagem vertical continua com o iOS. */
export function useToque(t: Toque) {
  const ref = useRef(t); ref.current = t;
  return useMemo(() => {
    let ini: { x: number; y: number; id: number } | null = null, lendo = false, espera = 0;
    const local = (ev: PointerEvent) => {
      const r = (ev.currentTarget as Element).getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top] as const;
    };
    const fim = () => { clearTimeout(espera); if (lendo) ref.current.aoSoltar?.(); ini = null; lendo = false; };
    return {
      onPointerDown(ev: PointerEvent) {
        if (!ev.isPrimary) return;
        ini = { x: ev.clientX, y: ev.clientY, id: ev.pointerId }; lendo = false;
        const [x, y] = local(ev);
        espera = window.setTimeout(() => { if (ini) { lendo = true; ref.current.aoPassar?.(x, y); } }, 220);
      },
      onPointerMove(ev: PointerEvent) {
        if (!ini || ev.pointerId !== ini.id) return;
        if (!lendo && Math.abs(ev.clientX - ini.x) > 7) {
          lendo = true; clearTimeout(espera);
          (ev.currentTarget as Element).setPointerCapture(ev.pointerId);
        }
        if (lendo) ref.current.aoPassar?.(...local(ev));
      },
      onPointerUp(ev: PointerEvent) {
        if (ini && !lendo && Math.abs(ev.clientY - ini.y) < 8) ref.current.aoTocar?.(...local(ev));
        fim();
      },
      onPointerCancel: fim,
    };
  }, []);
}
