import { useId, useState } from 'preact/hooks';
import { MESES, nomeDoMes, partes, porExtenso } from '../regras/datas';
import { brl, inteiro } from '../regras/dinheiro';
import { agrupar, CATEGORIAS, type Categoria, type Mes } from '../regras/modelo';
import { liquido } from '../regras/frases';
import { useToque, useTransicao } from '../ui/gesto';
import { alturaEm, area, caminho, inclinacoes, type Ponto } from './curva';

export const COR: Record<Categoria, [string, string]> = {
  Mercado: ['#3D63F5', '#fff'], Compras: ['#A77BFF', '#0E1024'], Restaurantes: ['#C4327A', '#fff'],
  Transporte: ['#1FA7A7', '#0E1024'], Lazer: ['#CF8A1E', '#0E1024'], Outros: ['#4A5078', '#fff'],
};
export interface PropsGrafico { m: Mes; antes: Mes | null; entrada: boolean; ordem: number; abrir?: (x?: string | number) => void; alto?: boolean | number }
const L = 318;
const Legenda = ({ children }: { children: preact.ComponentChildren }) => <p class="leitura">{children}</p>;
const abrev = (n: number) => MESES[n - 1].slice(0, 3);

/* ---------- Caminho do salário ---------- */
export function Salario({ m, entrada, ordem, abrir, alto }: PropsGrafico) {
  const uid = useId();
  const [foco, setFoco] = useState<number | null>(null);
  const partesS = [['Contas', m.contas, '#3D5BE8'], ['Gastos', m.debito, '#6A5BF2'], ['Cartão', m.cartao, '#8F6BFA'], ['Metas', Math.max(0, m.metas), '#B48CFF'], [m.atual ? 'Resta' : 'Sobra', Math.max(0, m.sobra), '#A9E4FF']] as const;
  const v = useTransicao([m.entrou, ...partesS.map(p => p[1])], 750, ordem * 90, entrada);
  const tem = partesS.map(p => p[1] > 0), vivas = tem.filter(Boolean).length, H = (typeof alto === 'number' ? alto : alto ? 330 : 246) - (alto ? 0 : (5 - vivas) * 22), vao = 9, saidas = v.slice(1), total = Math.max(v[0], saidas.reduce((a, b) => a + b), 1);
  // Cada faixa tem espaço mínimo para o nome; a espessura continua proporcional ao valor.
  const fino = 19, uso = H - vao * (vivas - 1);
  let k = uso / total;
  for (let volta = 0; volta < 4; volta++) { const pequenos = saidas.filter((s, i) => tem[i] && s * k < fino); k = (uso - pequenos.length * fino) / Math.max(1, total - pequenos.reduce((a, b) => a + b, 0)); }
  const alturaE = total * k, y0 = (H - alturaE) / 2;
  let a = y0, b = 0;
  // O que está zerado não ocupa lugar.
  const faixas = saidas.map((s, i) => { const h = s * k, cel = tem[i] ? Math.max(h, fino) : 0, r = { a, b: b + (cel - h) / 2, h, meio: b + cel / 2 }; a += h; b += tem[i] ? cel + vao : 0; return r; });
  const naFaixa = (y: number) => faixas.reduce((x, f, i) => tem[i] && Math.abs(f.meio - y) < Math.abs(faixas[x].meio - y) ? i : x, tem.indexOf(true));
  const toque = useToque({ aoPassar: (_, y) => setFoco(naFaixa(y)), aoSoltar: () => setFoco(null), aoTocar: () => abrir?.() });
  const saldoUsado = Math.max(0, -m.sobra);
  return <>
    <Legenda>{foco !== null ? <><b>{partesS[foco][0]}</b> R$ {brl(partesS[foco][1])}{m.entrou > 0 && `, ${Math.round(partesS[foco][1] / m.entrou * 100)}% do que entrou`}</> : saldoUsado ? `R$ ${brl(saldoUsado)} ${m.atual ? 'saem' : 'saíram'} do saldo que você já tinha` : `Entraram R$ ${brl(m.entrou)}`}</Legenda>
    <svg class="g" viewBox={`0 0 ${L} ${H}`} {...toque} aria-hidden="true">
      <defs>{partesS.map(([n, , c], i) => <linearGradient key={n} id={`${uid}s${i}`}><stop offset="0" stop-color="#4C6FFF" stop-opacity=".85" /><stop offset="1" stop-color={c} stop-opacity=".97" /></linearGradient>)}</defs>
      <rect x="0" y={y0} width="9" height={Math.min(1, v[0] / total) * alturaE} rx="4.5" fill="#fff" />
      {saldoUsado > 0 && <rect x="1" y={y0 + v[0] * k + 3} width="7" height={Math.max(0, alturaE - v[0] * k - 3)} rx="3.5" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="3 3" />}
      {faixas.map((f, i) => tem[i] && <g key={i} opacity={foco === null || foco === i ? 1 : .28}>
        <path d={`M13 ${f.a}C115 ${f.a} 105 ${f.b} 206 ${f.b}V${f.b + f.h}C105 ${f.b + f.h} 115 ${f.a + f.h} 13 ${f.a + f.h}Z`} fill={`url(#${uid}s${i})`} />
        <text x="217" y={f.meio + 5} class="rot">{partesS[i][0]}</text><text x={L} y={f.meio + 5} text-anchor="end" class="val">{inteiro(Math.round(saidas[i]))}</text>
      </g>)}
    </svg>
  </>;
}

/* ---------- Ritmo do mês ---------- */
const acumular = (d: number[], ate: number) => { let s = 0; return Array.from({ length: 31 }, (_, i) => (s += i < ate ? d[i] ?? 0 : 0)); };
export function Ritmo({ m, antes, entrada, ordem, abrir, alto }: PropsGrafico) {
  const uid = useId();
  const [foco, setFoco] = useState<number | null>(null);
  const H = alto ? 280 : 172, base = H - 26, topo = 14;
  const atual = acumular(m.porDia, m.ate), ini = m.desde, ant = antes ? acumular(antes.porDia, antes.diasNoMes) : atual.map(() => 0);
  const v = useTransicao([...atual, ...ant, m.ate, Math.max(atual[30], ant[30], 100)], 750, ordem * 90, entrada);
  const X = (i: number) => 4 + i * (L - 8) / 30, Y = (c: number) => base - c / Math.max(1, v[63]) * (base - topo);
  const pa = v.slice(0, 31).map((c, i): Ponto => [X(i), Y(c)]), pb = v.slice(31, 62).map((c, i): Ponto => [X(i), Y(c)]);
  const n = Math.max(1, v[62]), corte = X(n - 1), i = foco ?? m.ate - 1;
  const naX = (x: number, w: number) => Math.max(0, Math.min(30, Math.round((x / w * L - 4) / ((L - 8) / 30))));
  const toque = useToque({ aoPassar: x => setFoco(naX(x, largura())), aoSoltar: () => setFoco(null), aoTocar: () => abrir?.() });
  const passou = i < m.ate, cedo = i < ini;
  return <>
    <Legenda>{foco === null ? <><b>R$ {inteiro(m.total)}</b> {m.atual ? `até o dia ${m.ate}` : `em ${m.nome}`}{antes?.total ? `, contra ${inteiro(ant[m.atual ? m.ate - 1 : 30])} em ${antes.nome}` : ''}</>
      : <><b>Dia {i + 1}</b> {cedo ? 'você ainda não usava o app' : passou ? `R$ ${brl(atual[i])}` : 'ainda não chegou'}{antes?.total ? `, ${antes.nome} ${brl(ant[i])}` : ''}</>}</Legenda>
    <svg class="g" viewBox={`0 0 ${L} ${H}`} {...toque} aria-hidden="true">
      <defs><linearGradient id={`${uid}r-l`}><stop offset="0" stop-color="#4C7DFF" /><stop offset="1" stop-color="#A97BFF" /></linearGradient><linearGradient id={`${uid}r-a`} x2="0" y2="1"><stop offset="0" stop-color="#7A62FF" stop-opacity=".5" /><stop offset="1" stop-color="#3F5BFF" stop-opacity=".03" /></linearGradient><clipPath id={`${uid}r-c`}><rect x="-6" y="-8" width={corte + 6} height={H + 8} /></clipPath></defs>
      {antes?.total ? <path d={caminho(pb.slice(0, antes.diasNoMes))} fill="none" stroke="#B4BAE0" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round" /> : null}
      <g clip-path={`url(#${uid}r-c)`}><path d={`${caminho(pa.slice(ini))}V${base}H${X(ini)}Z`} fill={`url(#${uid}r-a)`} /><path d={caminho(pa.slice(ini))} fill="none" stroke={`url(#${uid}r-l)`} stroke-width="4" stroke-linecap="round" /></g>
      {[1, 10, 20, m.diasNoMes].map(d => <text key={d} x={X(d - 1)} y={H - 4} text-anchor={d === 1 ? 'start' : d > 20 ? 'end' : 'middle'} class="eixo">{d}</text>)}
      {foco !== null && <path d={`M${X(i)} 0V${base}`} stroke="#fff" opacity=".5" stroke-width="1.5" />}
      <circle cx={foco === null ? corte : X(i)} cy={foco === null ? alturaEm(pa, inclinacoes(pa), n - 1) : passou ? pa[i][1] : pb[i][1]} r="7" fill="#fff" />
    </svg>
  </>;
}
const largura = () => Math.min(L, innerWidth - 72);

/* ---------- Para onde foi ---------- */
const LT = 350;
function mosaico(vals: number[], H: number) {
  const ordem = vals.map((v, i) => ({ v, i })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const r = vals.map(() => [LT / 2, H / 2, 0, 0]);
  let x = 0, y = 0, w = LT, h = H, resta = ordem.reduce((s, o) => s + o.v, 0), k = 0;
  while (k < ordem.length) {
    // Junta itens na faixa enquanto as áreas ficarem mais próximas de um quadrado.
    const lado = w >= h ? h : w;
    let faixa = [ordem[k]], s = ordem[k].v;
    const pior = (f: typeof faixa, t: number) => { const esp = t / resta * (w * h) / lado; return Math.max(...f.map(o => { const l = o.v / t * lado; return Math.max(l / esp, esp / l); })); };
    while (k + faixa.length < ordem.length) {
      const nova = [...faixa, ordem[k + faixa.length]], t = s + nova[nova.length - 1].v;
      if (pior(nova, t) > pior(faixa, s)) break;
      faixa = nova; s = t;
    }
    const esp = s / resta * (w * h) / lado; let p = 0;
    for (const o of faixa) { const l = o.v / s * lado; r[o.i] = w >= h ? [x, y + p, esp, l] : [x + p, y, l, esp]; p += l; }
    if (w >= h) { x += esp; w -= esp; } else { y += esp; h -= esp; }
    resta -= s; k += faixa.length;
  }
  return r;
}
export function ParaOnde({ m, entrada, ordem, abrir }: PropsGrafico) {
  const c = agrupar(m), H = 244, alvo = mosaico(CATEGORIAS.map(n => c[n]), H);
  const v = useTransicao(alvo.flat(), 650, ordem * 90, entrada), g = 6;
  return <div class="mosaico" style={{ aspectRatio: `${LT} / ${H}` }}>{CATEGORIAS.map((n, i) => {
    const [x, y, w, h] = v.slice(i * 4, i * 4 + 4), final = alvo[i], [cor, tinta] = COR[n];
    if (!c[n]) return null;
    const valor = inteiro(c[n]), baixo = final[3] < 62, estreito = final[2] < n.length * 7.6 + 32 + (baixo ? valor.length * 8.5 : 0), grande = final[2] > 130 && final[3] > 112;
    return <button key={n} class={`peca${grande ? ' gr' : baixo ? ' bx' : ''}`} onClick={() => abrir?.(n)} aria-label={`${n}, R$ ${brl(c[n])}. Ver gastos`}
      style={{ left: `${x / LT * 100}%`, top: `${y / H * 100}%`, width: `calc(${w / LT * 100}% - ${x + w > LT - 1 ? 0 : g}px)`, height: `calc(${h / H * 100}% - ${y + h > H - 1 ? 0 : g}px)`, color: tinta, background: `linear-gradient(155deg, ${cor}, color-mix(in oklab, ${cor} ${tinta === '#fff' ? 74 : 87}%, #0C0E20))` }}>
      <span>{estreito ? (n.length <= (final[2] < 72 ? 4 : 6) ? n : `${n.slice(0, final[2] < 72 ? 4 : 6)}.`) : n}</span>{!(baixo && final[2] < valor.length * 8.5 + 62) && <b style={grande ? { fontSize: `${Math.min(46, (final[2] - 42) / (valor.length * .58))}px` } : undefined}>{valor}</b>}</button>;
  })}</div>;
}

/* ---------- Dias quentes ---------- */
const RAMPA: [number, number, number][] = [[33, 36, 74], [60, 56, 138], [106, 82, 222], [188, 166, 255]];
function calor(p: number) {
  const i = Math.min(2, Math.floor(p * 3)), t = p * 3 - i, c = RAMPA[i].map((a, j) => Math.round(a + (RAMPA[i + 1][j] - a) * t));
  return `rgb(${c.join()})`;
}
export function DiasQuentes({ m, entrada, ordem, abrir }: PropsGrafico) {
  const [foco, setFoco] = useState<number | null>(null);
  const max = Math.max(...m.comprasPorDia, 1), quente = m.comprasPorDia.indexOf(max);
  const v = useTransicao(Array.from({ length: 31 }, (_, i) => (m.comprasPorDia[i] ?? 0) / max), 650, ordem * 90, entrada);
  const vazio = (partes(m.chave).sem + 6) % 7, linhas = Math.ceil((vazio + m.diasNoMes) / 7), LC = 43, AL = 41;
  const qual = (x: number, y: number) => {
    const e = L / largura(), c = Math.floor(x * e / (L / 7)), l = Math.floor((y * e - 20) / AL), d = l * 7 + c - vazio;
    return d >= 0 && d < m.diasNoMes ? d : null;
  };
  const toque = useToque({ aoPassar: (x, y) => setFoco(qual(x, y)), aoSoltar: () => setFoco(null), aoTocar: (x, y) => abrir?.(qual(x, y) ?? undefined) });
  const i = foco ?? quente;
  return <>
    <Legenda>{foco === null && m.total ? <><b>R$ {brl(max)}</b> em compras neste dia</> : i >= 0 && m.total ? <><b>{porExtenso(m.chave + i)}</b> {i < m.desde ? 'você ainda não usava o app' : i < m.ate ? `R$ ${brl(m.comprasPorDia[i])}` : 'ainda não chegou'}</> : 'Quando você gastar, os dias acendem aqui'}</Legenda>
    <svg class="g" viewBox={`0 0 ${L} ${20 + linhas * AL}`} {...toque} aria-hidden="true">
      {'STQQSSD'.split('').map((s, k) => <text key={k} x={(k + .5) * L / 7} y="11" text-anchor="middle" class="eixo">{s}</text>)}
      {Array.from({ length: m.diasNoMes }, (_, d) => {
        const c = (d + vazio) % 7, l = Math.floor((d + vazio) / 7), x = c * L / 7 + (L / 7 - LC) / 2, y = 20 + l * AL, p = v[d], fut = d >= m.ate || d < m.desde;
        return <g key={d}><rect x={x} y={y} width={LC} height={AL - 5} rx="11" fill={p > .004 ? calor(Math.min(1, p)) : fut ? 'transparent' : '#1A1D38'} stroke={d === i && m.total ? '#fff' : fut ? '#262A4C' : 'none'} stroke-width={d === i && m.total ? 2 : 1} />
          <text x={x + LC / 2} y={y + 23} text-anchor="middle" class="cel" fill={p > .78 ? '#12132A' : p > .004 ? '#fff' : '#A3AAD6'}>{d + 1}</text></g>;
      })}
    </svg>
  </>;
}

/* ---------- Parcelas acabando ---------- */
export function Parcelas({ m, entrada, ordem, abrir, alto }: PropsGrafico) {
  const uid = useId();
  const [foco, setFoco] = useState<number | null>(null);
  const n = Math.max(1, m.parcelas.length), N = Math.max(12, n), vals = Array.from({ length: N }, (_, i) => m.parcelas[i]?.centavos ?? 0), cada = Math.ceil(n / 9);
  const v = useTransicao([...vals, n], 700, ordem * 90, entrada), max = Math.max(...vals, 1);
  const H = alto ? 280 : 196, base = H - 22, passo = L / Math.max(1, v[N]), larg = Math.min(46, passo - Math.min(7, passo * .22)), i = foco ?? 0, p = m.parcelas[i];
  const toque = useToque({ aoPassar: x => setFoco(Math.max(0, Math.min(n - 1, Math.floor(x / largura() * n)))), aoSoltar: () => setFoco(null), aoTocar: () => abrir?.() });
  if (!m.parcelas.length) return <Legenda>Uma compra parcelada aparece aqui, mês a mês, até acabar.</Legenda>;
  return <>
    <Legenda><b>R$ {brl(p.centavos)}</b> em {nomeDoMes(p.mes)}{partes(p.mes).a > partes(m.chave).a + 1 ? ` de ${partes(p.mes).a}` : ''}, {p.itens.length} {p.itens.length === 1 ? 'compra' : 'compras'}</Legenda>
    <svg class="g" viewBox={`0 0 ${L} ${H}`} {...toque} aria-hidden="true">
      <defs><linearGradient id={`${uid}p-a`} x2="0" y2="1"><stop offset="0" stop-color="#8A6BFF" /><stop offset="1" stop-color="#3F4FD0" /></linearGradient><linearGradient id={`${uid}p-b`} x2="0" y2="1"><stop offset="0" stop-color="#A9E4FF" /><stop offset="1" stop-color="#5B7DFF" /></linearGradient></defs>
      {m.parcelas.map((q, k) => {
        const h = Math.max(0, v[k] / max * (base - 24)), x = k * passo + (passo - larg) / 2;
        return <g key={k}><rect x={x} y={base - h} width={larg} height={h} rx={Math.min(11, h / 2, larg / 3)} fill={k === i ? `url(#${uid}p-b)` : `url(#${uid}p-a)`} />
          {cada === 1 && <text x={x + larg / 2} y={base - h - 7} text-anchor="middle" class="num">{inteiro(q.centavos)}</text>}
          {k % cada === 0 && <text x={x + larg / 2} y={H - 3} text-anchor="middle" class="eixo">{abrev(partes(q.mes).m)}</text>}</g>;
      })}
    </svg>
  </>;
}

/* ---------- Patrimônio ---------- */
export function Patrimonio({ m, entrada, ordem, abrir, alto }: PropsGrafico) {
  const uid = useId();
  const [foco, setFoco] = useState<number | null>(null);
  const p = m.patrimonio, n = p.length, i = foco ?? n - 1, u = p[i], N = 12;
  // Sempre 12 posições, para a troca de mês deslizar em vez de pular.
  const pad = <T,>(f: (x: (typeof p)[number]) => T) => Array.from({ length: N }, (_, k) => f(p[Math.min(k, n - 1)]));
  // Conta negativa não tem área: quem mostra é a linha, abaixo do zero.
  const total = Math.max(...p.map(x => Math.max(0, x.contas) + x.reserva + x.metas + x.investimentos), 1), fundo = Math.min(0, ...p.map(liquido));
  const v = useTransicao([...pad(x => Math.max(0, x.contas)), ...pad(x => x.reserva + x.metas), ...pad(x => x.investimentos), ...pad(liquido), total, fundo], 700, ordem * 90, entrada);
  const H = alto ? 290 : 186, base = H - 24, X = (k: number) => 4 + k * (L - 8) / Math.max(1, n - 1), Y = (c: number) => base - (c - v[4 * N + 1]) / Math.max(1, v[4 * N] - v[4 * N + 1]) * (base - 10);
  const toque = useToque({ aoPassar: x => setFoco(Math.max(0, Math.min(n - 1, Math.round(x / largura() * (n - 1))))), aoSoltar: () => setFoco(null), aoTocar: () => abrir?.() });
  const ks = Array.from({ length: n }, (_, k) => k), pilha = (q: number) => ks.map((k): Ponto => [X(k), Y([0, N, 2 * N].slice(0, q).reduce((s, o) => s + v[o + k], 0))]);
  const cores = ['#2A3BA8', '#4B6DF5', `url(#${uid}pt)`], nomes = ['Contas', u.metas ? 'Reserva e metas' : 'Reserva', 'Investimentos'], tinta = ['#fff', '#fff', '#12132A'];
  const ult = [u.contas, u.reserva + u.metas, u.investimentos];
  return <>
    <Legenda>{n > 1 && <b>{liquido(u) < 0 ? '−' : ''}R$ {inteiro(Math.abs(liquido(u)))}</b>} {foco === null ? n > 1 ? 'já descontado o cartão' : 'Já descontado o cartão. A evolução aparece a partir do segundo mês' : `em ${nomeDoMes(u.mes)}`}</Legenda>
    <svg class="g" viewBox={`0 0 ${L} ${H}`} {...toque} aria-hidden="true">
      <defs><linearGradient id={`${uid}pt`} x2="0" y2="1"><stop offset="0" stop-color="#BBA0FF" /><stop offset="1" stop-color="#8566F2" /></linearGradient></defs>
      {n > 1 ? cores.map((c, k) => <path key={k} d={area(pilha(k + 1), pilha(k))} fill={c} />)
        // Um mês só não é tendência: vira uma coluna, não uma área.
        : cores.map((c, k) => <rect key={k} x="4" width="130" y={pilha(k + 1)[0][1]} height={Math.max(0, pilha(k)[0][1] - pilha(k + 1)[0][1])} fill={c} />)}
      {n > 1 && <path d={caminho(ks.map((k): Ponto => [X(k), Y(v[3 * N + k])]))} fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" />}
      {fundo < 0 && <path d={`M4 ${Y(0)}H${L - 4}`} stroke="#A3AAD6" stroke-width="1" stroke-dasharray="2 4" />}
      {foco !== null && n > 1 && <path d={`M${X(i)} 4V${base}`} stroke="#fff" opacity=".6" stroke-width="1.5" />}
      {n > 1 && <circle cx={X(i)} cy={Y(v[3 * N + i])} r="6" fill="#fff" />}
      {nomes.map((nome, k) => { // O nome só entra se couber inteiro na faixa, também na ponta esquerda dele, onde ela pode ser mais fina.
        const f = n > 1 ? Math.min(1, 150 / (X(n - 1) - X(n - 2))) : 0, y = (q: number) => { const t = pilha(q); return [t[n - 1][1], n > 1 ? t[n - 1][1] + (t[n - 2][1] - t[n - 1][1]) * f : t[n - 1][1]]; };
        const topo = Math.max(...y(k + 1)), pe = Math.min(...y(k)); return pe - topo > (n > 1 ? 17 : 8) && <text key={k} x={n > 1 ? L - 16 : 148} y={k === 2 && n > 1 ? pe - 9 : (topo + pe) / 2 + 5} text-anchor={n > 1 ? 'end' : 'start'} class="dentro" fill={n > 1 ? tinta[k] : '#fff'}>{nome} {inteiro(ult[k])}</text>; })}
      {p.map((q, k) => (n - 1 - k) % (n > 8 ? 2 : 1) === 0 && <text key={k} x={X(k)} y={H - 4} text-anchor={k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle'} class="eixo">{abrev(partes(q.mes).m)}</text>)}
    </svg>
  </>;
}
