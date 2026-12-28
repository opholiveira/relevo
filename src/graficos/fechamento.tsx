import { useId, useState } from 'preact/hooks';
import { nomeDoMes, partes, porExtenso } from '../regras/datas';
import { brl, inteiro } from '../regras/dinheiro';
import type { Fechamento } from '../regras/fechamento';
import { useToque, useTransicao } from '../ui/gesto';
import { COR } from './painel';
import { alturaEm, caminho, inclinacoes, type Ponto } from './curva';

const L = 390, sinal = (c: number) => `${c < 0 ? '−' : ''}${inteiro(Math.abs(c))}`;
const dedo = (n: number, mudar: (i: number | null) => void) => ({ aoPassar: (x: number) => mudar(Math.max(0, Math.min(n - 1, Math.floor((x / innerWidth * L - 20) / ((L - 40) / n))))), aoSoltar: () => mudar(null) });

/** O mês inteiro como uma linha só, de ponta a ponta da tela. */
export function LinhaDoMes({ f }: { f: Fechamento }) {
  const uid = useId(), s = f.saldos, n = s.length, H = 396, [foco, setFoco] = useState<number | null>(null), [p] = useTransicao([1], 1100, 120, true);
  const max = Math.max(...s, 1), min = Math.min(...s, 0), X = (i: number) => 22 + i * (L - 44) / (n - 1), Y = (c: number) => 330 - (c - min) / (max - min) * 270;
  const pts = s.map((c, i): Ponto => [X(i), Y(c)]), linha = caminho(pts), ponta = p * (n - 1), i = foco ?? n - 1;
  const menor = s.indexOf(Math.min(...s)), maior = s.indexOf(max), dia = (k: number) => f.de + k - 1;
  const marca = (k: number, abaixo: boolean) => { const x = X(k), a = x < 70 ? 'start' : x > L - 70 ? 'end' : 'middle'; return <g key={k} opacity={ponta >= k && foco === null ? 1 : 0}><circle cx={x} cy={Y(s[k])} r="4.5" fill="#0E1024" stroke="#fff" stroke-width="2.5" /><text x={x + (a === 'start' ? -4 : a === 'end' ? 4 : 0)} y={Y(s[k]) + (abaixo ? 25 : -15)} text-anchor={a} class="ev">{sinal(s[k])}</text></g>; };
  const toque = useToque({ aoPassar: x => setFoco(Math.max(0, Math.min(n - 1, Math.round((x / innerWidth * L - 22) / ((L - 44) / (n - 1)))))), aoSoltar: () => setFoco(null) });
  const dif = s[n - 1] - s[0], comeco = f.m.completo ? 'no começo' : `no dia ${partes(f.de).d}`;
  // Além das pontas, só o ponto mais alto e o mais baixo, quando não encostam um no outro.
  const pontos: number[] = [];
  for (const k of [maior, menor, 0]) if (k < n - 1 && pontos.every(q => Math.abs(k - q) > 4 || Math.abs(Y(s[k]) - Y(s[q])) > 50)) pontos.push(k);
  const negativos = s.slice(1).filter(c => c < 0).length;
  return <>
    <p class="leitura">{foco === null ? <>{dif ? <><b>R$ {brl(Math.abs(dif))}</b> a {dif > 0 ? 'mais' : 'menos'} que {comeco}</> : `O mesmo que ${comeco}`}{negativos > 0 && `, ${negativos === 1 ? '1 dia' : `${negativos} dias`} abaixo de zero`}</> : <><b>{i === 0 ? 'No começo' : porExtenso(dia(i))}</b> {s[i] < 0 ? '−' : ''}R$ {brl(Math.abs(s[i]))}</>}</p>
    <svg class="g" viewBox={`0 0 ${L} ${H}`} {...toque} aria-hidden="true">
      <defs><linearGradient id={`${uid}l`}><stop offset="0" stop-color="#4C7DFF" /><stop offset="1" stop-color="#B78BFF" /></linearGradient><linearGradient id={`${uid}a`} x2="0" y2="1"><stop offset="0" stop-color="#7A62FF" stop-opacity=".55" /><stop offset="1" stop-color="#3F5BFF" stop-opacity=".04" /></linearGradient><radialGradient id={`${uid}b`}><stop offset="0" stop-color="#A98BFF" stop-opacity=".7" /><stop offset="1" stop-color="#A98BFF" stop-opacity="0" /></radialGradient><clipPath id={`${uid}c`}><rect x="-10" y="-20" width={X(ponta) + 10} height={H + 40} /></clipPath></defs>
      <g clip-path={`url(#${uid}c)`}><path d={`${linha}V${Y(0)}H${X(0)}Z`} fill={`url(#${uid}a)`} /><path d={linha} fill="none" stroke={`url(#${uid}l)`} stroke-width="6" stroke-linecap="round" stroke-linejoin="round" /></g>
      <path d={`M22 ${Y(0)}H${L - 22}`} stroke="#4A5078" stroke-width="1.5" />
      {s.slice(1).map((_, k) => partes(dia(k + 1)).d).map((d, k) => (d === 1 || d % 10 === 0 && d < 30 || k === n - 2) && <text key={k} x={X(k + 1)} y="386" text-anchor={k === n - 2 ? 'end' : 'middle'} class="eixo">{d}</text>)}
      {pontos.map(k => marca(k, k === menor))}
      {foco !== null && <path d={`M${X(i)} 10V350`} stroke="#fff" opacity=".45" stroke-width="1.5" />}
      {(() => { const x = foco === null ? X(ponta) : X(i), y = foco === null ? alturaEm(pts, inclinacoes(pts), ponta) : Y(s[i]); return <><circle cx={x} cy={y} r="26" fill={`url(#${uid}b)`} /><circle cx={x} cy={y} r="8" fill="#fff" /></>; })()}
    </svg>
  </>;
}

/** Barras pela mesma escala, com um traço onde a categoria estava no mês anterior. */
export function Disputa({ f }: { f: Fechamento }) {
  const cs = f.categorias, max = Math.max(...cs.map(c => Math.max(c.centavos, c.antes ?? 0))), v = useTransicao(cs.map(c => c.centavos / max), 800, 120, true);
  return <>
    <p class="leitura">{f.antes ? `O traço branco marca ${f.antes.nome}` : `R$ ${brl(f.m.total)} no total`}</p>
    <ul class="disputa">{cs.map((c, i) => <li key={c.nome}><p><span>{c.nome}</span><b>{inteiro(c.centavos)}</b></p>
      <div><i style={{ width: `${v[i] * 100}%`, background: `linear-gradient(90deg, color-mix(in oklab, ${COR[c.nome][0]} 62%, #0C0E20), ${COR[c.nome][0]})` }} />{!!c.antes && <em style={{ left: `calc(${c.antes / max * 100}% - 3px)` }}><span class="so-leitor">{f.antes!.nome}: R$ {brl(c.antes)}</span></em>}</div></li>)}</ul>
  </>;
}

/** Um dia, uma coluna. O mais caro acende. */
export function Colunas({ f }: { f: Fechamento }) {
  const uid = useId(), d = f.m.comprasPorDia, n = d.length, max = Math.max(...d), caro = d.indexOf(max), [foco, setFoco] = useState<number | null>(null), H = 250, base = 222;
  const v = useTransicao(d.map(c => c / max), 800, 120, true), passo = (L - 40) / n, i = foco ?? caro, toque = useToque(dedo(n, setFoco));
  return <>
    <p class="leitura">{foco === null ? <><b>R$ {brl(max)}</b> em compras. {f.semCompra > 0 && `${f.semCompra === 1 ? '1 dia' : `${f.semCompra} dias`} sem nenhuma.`}</> : <><b>{porExtenso(f.m.chave + i)}</b> {i < f.m.desde ? 'você ainda não usava o app' : `R$ ${brl(d[i])}`}</>}</p>
    <svg class="g" viewBox={`0 0 ${L} ${H}`} {...toque} aria-hidden="true">
      <defs><linearGradient id={`${uid}a`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="10" y2={base}><stop offset="0" stop-color="#A77BFF" /><stop offset="1" stop-color="#4159E6" /></linearGradient><linearGradient id={`${uid}b`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="10" y2={base}><stop offset="0" stop-color="#E4F6FF" /><stop offset="1" stop-color="#5B8DFF" /></linearGradient></defs>
      {d.map((c, k) => { const h = c ? Math.max(4, v[k] * (base - 12)) : 2, x = 20 + k * passo; return <g key={k}>
        {k >= f.m.desde && <rect x={x + 1.2} y={base - h} width={passo - 2.4} height={h} rx={Math.min(4.5, h / 2)} fill={c ? `url(#${uid}${k === i ? 'b' : 'a'})` : k === i ? '#fff' : '#33385F'} />}
        {(k === 0 || (k + 1) % 5 === 0 && k < 29 || (k === n - 1 && n > 30)) && <text x={x + passo / 2} y="244" text-anchor="middle" class="eixo">{k + 1}</text>}</g>; })}
    </svg>
  </>;
}

/** O salário do mês seguinte como um bloco, com o que já tem destino ocupando o espaço dele. */
export function Bloco({ f }: { f: Fechamento }) {
  const s = f.seguinte, itens = ([['Contas', s.contas, '#4663F2', '#fff'], [f.m.parcelas.length ? 'Fatura e parcelas' : 'Fatura do cartão', s.faturas, '#8465F5', '#fff'], ['Reserva e metas', s.metas, '#B79BFF', '#12132A']] as const).filter(x => x[1] > 0);
  const total = Math.max(s.entra, s.sai), resta = s.entra - s.sai, v = useTransicao(itens.map(x => x[1] / total * 100), 800, 120, true);
  return <>
    <p class="leitura">{s.entra ? <>{resta >= 0 ? <>Restam <b>R$ {brl(resta)}</b> do salário de {nomeDoMes(s.mes)}</> : <><b>R$ {brl(-resta)}</b> a mais que o salário de {nomeDoMes(s.mes)}</>}</> : `Nenhum salário marcado para ${nomeDoMes(s.mes)}`}</p>
    <div class="bloco">{itens.map(([n, c, cor, tinta], i) => <div key={n} style={{ flexGrow: v[i], background: `linear-gradient(120deg, ${cor}, color-mix(in oklab, ${cor} 72%, #0C0E20))`, color: tinta }} class={c / total < .11 ? 'fino' : ''}><span>{n}</span><b>{inteiro(c)}</b></div>)}
      {resta > 0 && <div style={{ flexGrow: 100 - v.reduce((a, b) => a + b, 0) }} class={`resta${resta / total < .11 ? ' fino' : ''}`}><span>Resta</span><b>{inteiro(resta)}</b></div>}</div>
  </>;
}
