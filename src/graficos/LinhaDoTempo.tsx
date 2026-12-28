import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { partes, porExtenso, type Dia } from '../regras/datas';
import { inteiro } from '../regras/dinheiro';
import { saldoEm, type Estado, type Evento } from '../regras/modelo';
import { reduzMovimento } from '../ui/gesto';
import { alturaEm, caminho, inclinacoes, type Ponto } from './curva';

const LARG = 19;          // pontos por dia no desenho
const DEDO = 13;          // pontos de dedo por dia
const CASA = 122;         // onde "hoje" fica na tela
const BORDA = 22;         // faixa do gesto de voltar do iOS

/** O marcador anda com o dedo e desacelera perto das bordas; aí o terreno desliza por baixo. */
const marcadorX = (dt: number, w: number) => dt >= 0 ? CASA + (w - CASA - 62) * (1 - Math.exp(-dt / 14)) : CASA - 62 * (1 - Math.exp(dt / 7));

interface Props { e: Estado; dia: Dia; aoMudar: (d: Dia, tocou: boolean) => void }

const curto = (t: string) => t.length > 18 ? `${t.slice(0, 17)}…` : t;

export function LinhaDoTempo({ e, dia, aoMudar }: Props) {
  const caixa = useRef<HTMLDivElement>(null), mundo = useRef<SVGGElement>(null), marca = useRef<SVGGElement>(null), dica = useRef<SVGGElement>(null);
  const [{ w, h }, setTam] = useState({ w: 390, h: 300 });
  const base = h - 46, topo = 66;

  useLayoutEffect(() => {
    const o = new ResizeObserver(([x]) => setTam({ w: x.contentRect.width, h: Math.max(220, x.contentRect.height) }));
    o.observe(caixa.current!); return () => o.disconnect();
  }, []);

  const cena = useMemo(() => {
    const previstos = e.dados.previstos.filter(p => p.dia >= e.hoje && p.dia <= e.fim);
    const max = Math.max(100, ...e.saldos, ...previstos.map(p => saldoEm(e, p.dia) + p.centavos)), min = Math.min(0, ...e.saldos), k = (base - topo) / (max - min);
    const X = (d: Dia) => (d - e.inicio) * LARG, Y = (v: number) => base - (v - min) * k;
    const pts: Ponto[] = e.saldos.map((v, i) => [i * LARG, Y(v)]), iHoje = e.hoje - e.inicio;
    const fim = pts[pts.length - 1][0];
    const fut = pts.slice(iHoje);
    // Um rótulo por evento grande, sem que dois se encostem.
    const marcos = e.eventos.filter(v => v.tipo !== 'gasto' && v.tipo !== 'ajuste' && v.dia <= e.fim && v.dia >= e.inicio);
    const ocupado: [number, number][] = [], rotulos = new Set<Evento>();
    for (const v of [...marcos].sort((a, b) => Math.abs(b.centavos) - Math.abs(a.centavos))) {
      const x = X(v.dia), f: [number, number] = v.centavos > 0 ? [x - 80, x + 8] : [x - 4, x + 82];
      if (Math.abs(v.centavos) >= 25000 && ocupado.every(o => f[1] < o[0] || f[0] > o[1])) { ocupado.push(f); rotulos.add(v); }
    }
    return { X, Y, previstos, temNegativo: min < 0, pts, m: inclinacoes(pts), fim, marcos, rotulos, passado: caminho(pts.slice(0, iHoje + 1)), futuro: caminho(fut), area: `${caminho(fut)}V${base}H${X(e.hoje)}Z`, areaP: `${caminho(pts.slice(0, iHoje + 1))}V${base}H0Z` };
  }, [e, base]);

  const t = useRef(dia as number), anim = useRef(0), ultimo = useRef(dia);
  const avisa = useRef(aoMudar); avisa.current = aoMudar;

  // Sempre a versão mais nova, mesmo dentro de uma animação que já começou.
  const desenha = useRef<(avisar: boolean) => void>(() => {});
  const posiciona = (avisar = false) => desenha.current(avisar);
  desenha.current = avisar => {
    const dt = t.current - e.hoje, mx = marcadorX(dt, w), i = t.current - e.inicio, y = alturaEm(cena.pts, cena.m, i);
    mundo.current?.setAttribute('transform', `translate(${(mx - i * LARG).toFixed(2)} 0)`);
    marca.current?.setAttribute('transform', `translate(${mx.toFixed(2)} ${y.toFixed(2)})`);
    marca.current?.firstElementChild?.setAttribute('d', `M0 ${(38 - y).toFixed(1)}V${(base - y).toFixed(1)}`);
    dica.current?.setAttribute('transform', `translate(${Math.max(76, Math.min(w - 76, mx)).toFixed(2)} 0)`);
    const d = Math.round(t.current);
    if (avisar && d !== ultimo.current) { ultimo.current = d; avisa.current(d, false); }
  };
  const vai = (alvo: number, ms = 420, avisar = false) => {
    cancelAnimationFrame(anim.current);
    alvo = Math.max(e.inicio, Math.min(e.fim, alvo));
    if (reduzMovimento()) { t.current = alvo; posiciona(avisar); return; }
    const de = t.current, t0 = performance.now();
    const passo = (a: number) => {
      const p = Math.min(1, Math.max(0, (a - t0) / ms));
      t.current = de + (alvo - de) * (1 - (1 - p) ** 3); posiciona(avisar);
      if (p < 1) anim.current = requestAnimationFrame(passo);
    };
    anim.current = requestAnimationFrame(passo);
  };
  useLayoutEffect(() => posiciona(), [cena, w]);
  useEffect(() => { if (dia !== ultimo.current) { ultimo.current = dia; vai(dia); } }, [dia]);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  const g = useRef<{ x: number; t: number; id: number; move: boolean; rastro: [number, number][] } | null>(null);
  const baixo = (ev: PointerEvent) => {
    if (!ev.isPrimary || (ev.pointerType === 'touch' && ev.clientX < BORDA)) return;
    cancelAnimationFrame(anim.current);
    g.current = { x: ev.clientX, t: t.current, id: ev.pointerId, move: false, rastro: [[ev.timeStamp, ev.clientX]] };
  };
  const move = (ev: PointerEvent) => {
    const a = g.current; if (!a || a.id !== ev.pointerId) return;
    if (!a.move) {
      if (Math.abs(ev.clientX - a.x) < 5) return;
      a.move = true; a.x = ev.clientX;
      (ev.currentTarget as Element).setPointerCapture(ev.pointerId);
    }
    a.rastro.push([ev.timeStamp, ev.clientX]); if (a.rastro.length > 6) a.rastro.shift();
    t.current = Math.max(e.inicio, Math.min(e.fim, a.t + (ev.clientX - a.x) / DEDO)); posiciona(true);
  };
  const cima = (ev: PointerEvent) => {
    const a = g.current; g.current = null; if (!a) return;
    if (!a.move) {
      // Toque: vai ao evento mais perto, ou ao dia tocado.
      const r = caixa.current!.getBoundingClientRect(), i = t.current - e.inicio;
      const d = e.inicio + (ev.clientX - r.left - marcadorX(t.current - e.hoje, w) + i * LARG) / LARG;
      const perto = [...cena.marcos, ...cena.previstos].filter(v => Math.abs(v.dia - d) < 1.3).sort((p, q) => Math.abs(p.dia - d) - Math.abs(q.dia - d))[0];
      const alvo = Math.max(e.inicio, Math.min(e.fim, perto?.dia ?? Math.round(d)));
      ultimo.current = alvo; vai(alvo); avisa.current(alvo, true); return;
    }
    const [t0, x0] = a.rastro[0], v = (ev.clientX - x0) / Math.max(1, ev.timeStamp - t0);
    vai(Math.round(t.current + (Math.abs(v) > .25 ? v * 190 / DEDO : 0)), Math.abs(v) > .25 ? 620 : 160, true);
  };
  const solta = () => { if (g.current?.move) vai(Math.round(t.current), 160, true); g.current = null; };

  const { X, Y } = cena, eHoje = dia === e.hoje;
  const texto = eHoje ? 'Hoje' : porExtenso(dia);
  const dias = useMemo(() => Array.from({ length: e.fim - e.inicio + 1 }, (_, i) => e.inicio + i), [e.inicio, e.fim]);

  return (
    <div class="tempo" ref={caixa}>
      <svg width={w} height={h} onPointerDown={baixo} onPointerMove={move} onPointerUp={cima} onPointerCancel={solta} aria-hidden="true">
        <defs>
          <linearGradient id="lt-l" gradientUnits="userSpaceOnUse" x1={X(e.hoje)} x2={X(e.hoje + 34)} y1="0" y2="0"><stop offset="0" stop-color="#4C7DFF" /><stop offset=".45" stop-color="#8A5CFF" /><stop offset="1" stop-color="#9FD4FF" /></linearGradient>
          <linearGradient id="lt-a" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={topo} y2={base}><stop offset="0" stop-color="#7A62FF" stop-opacity=".58" /><stop offset="1" stop-color="#3F5BFF" stop-opacity=".04" /></linearGradient>
          <radialGradient id="lt-r"><stop offset="0" stop-color="#6E8DFF" stop-opacity=".75" /><stop offset="1" stop-color="#6E8DFF" stop-opacity="0" /></radialGradient>
        </defs>
        <g ref={mundo}>
          <path d={cena.areaP} fill="#8C93C8" opacity=".09" /><path d={cena.area} fill="url(#lt-a)" />
          <path d={cena.passado} fill="none" stroke="#7981B5" stroke-width="2.5" /><path d={cena.futuro} fill="none" stroke="url(#lt-l)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
          {dias.map(d => { const p = partes(d), forte = d === e.hoje || p.d === 1; return <rect key={d} x={X(d) - 1} y={base + 9} width="2" height={forte ? 9 : 5} rx="1" fill={d === e.hoje ? '#fff' : forte ? '#8E96C4' : '#444A78'} />; })}
          {dias.filter(d => d === e.hoje || (partes(d).d % 5 === 0 && partes(d).d < 30 && Math.abs(d - e.hoje) > 1) || partes(d).d === 1).map(d => <text key={d} x={X(d)} y={base + 36} text-anchor="middle" class={d === e.hoje ? 'eixo-f' : 'eixo'}>{partes(d).d === 1 && d !== e.hoje ? porExtenso(d).slice(6, 9) : partes(d).d}</text>)}
          {cena.marcos.map(v => {
            const x = X(v.dia), y = Y(saldoEm(e, v.dia)), sobe = v.centavos > 0, fut = v.dia >= e.hoje;
            return <g key={v.id} opacity={fut ? 1 : .6}>
              <circle cx={x} cy={y} r={cena.rotulos.has(v) ? 5 : 3.5} fill="#0D0F22" stroke="#fff" stroke-width="2" />
              {/* Hoje fica sob a etiqueta do dia, e a lista logo abaixo já mostra. */}
              {cena.rotulos.has(v) && v.dia !== e.hoje && <text class="ev" text-anchor={sobe ? 'end' : 'start'} x={x + (sobe ? -13 : 10)} y={sobe ? Math.max(y + 2, 56) : y - 31}>{curto(v.nome.replace(' do cartão', ''))}<tspan class="ev-v" x={x + (sobe ? -13 : 10)} dy="17">{sobe ? '+' : ''}{inteiro(Math.abs(v.centavos))}</tspan></text>}
            </g>;
          })}
          {cena.previstos.map(v => {
            // Tracejado: até onde o saldo iria se este dinheiro chegasse.
            const x = X(v.dia), y = Y(saldoEm(e, v.dia)), alto = Y(saldoEm(e, v.dia) + v.centavos);
            return <g key={v.id}><path d={`M${x} ${y}V${alto + 6}`} stroke="#C9CEF2" stroke-width="2" stroke-dasharray="3 5" stroke-linecap="round" /><circle cx={x} cy={alto} r="5" fill="#0D0F22" stroke="#C9CEF2" stroke-width="2" stroke-dasharray="3 3" />
              <text class="ev" text-anchor="end" x={x + 5} y={alto - 31}>{v.desc.length > 11 ? `${v.desc.slice(0, 10)}…` : v.desc}<tspan class="ev-v" x={x + 5} dy="17">+{inteiro(v.centavos)}</tspan></text></g>;
          })}
        </g>
        {cena.temNegativo && <><path d={`M0 ${Y(0)}H${w}`} stroke="#8E96C4" stroke-dasharray="1.5 6" stroke-linecap="round" opacity=".8" /><text x={w - 14} y={Y(0) - 7} text-anchor="end" class="eixo min">zero</text></>}
        <g ref={marca}><path d="" stroke="#fff" stroke-width="1.5" opacity=".5" /><circle r="34" fill="url(#lt-r)" /><circle r="9" fill="#fff" /><circle r="4" fill="#4C6FFF" /></g>
        <g ref={dica}><rect x="-66" y="2" width="132" height="36" rx="12" fill="#262A4E" /><text y="25" text-anchor="middle" class="dica">{texto}</text></g>
      </svg>
    </div>
  );
}
