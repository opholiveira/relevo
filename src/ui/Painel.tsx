import type { FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { DiasQuentes, ParaOnde, Parcelas, Patrimonio, Ritmo, Salario, type PropsGrafico } from '../graficos/painel';
import { nomeDoMes, porExtenso, type Dia } from '../regras/datas';
import { brl } from '../regras/dinheiro';
import * as frases from '../regras/frases';
import { agrupar, CATEGORIAS, meses, parcelaAntiga, resumo, type Categoria, type Estado, type Lancamento, type Mes } from '../regras/modelo';
import { useAcoes, type Tela } from './acoes';
import { Oferta } from './Fechamento';
import { Folha, Linhas } from './Folha';

type Chave = 'salario' | 'ritmo' | 'onde' | 'dias' | 'parcelas' | 'patrimonio';
const GRAFICOS: { k: Chave; G: FunctionComponent<PropsGrafico>; solto?: boolean; /** Sem isto, não há o que desenhar. */ tem?: (m: Mes) => unknown; titulo: (m: Mes, a: Mes | null) => string }[] = [
  { k: 'salario', G: Salario, tem: m => m.entrou || [m.contas, m.debito, m.cartao, m.metas].filter(Boolean).length > 1, titulo: frases.salario },
  { k: 'ritmo', G: Ritmo, /* Um dia só não é ritmo. */ tem: m => m.total && m.ate - m.desde > 1, titulo: frases.ritmo },
  { k: 'onde', G: ParaOnde, solto: true, tem: m => m.total, titulo: frases.categorias },
  { k: 'dias', G: DiasQuentes, tem: m => m.total, titulo: frases.diasQuentes },
  { k: 'parcelas', G: Parcelas, tem: m => m.parcelas.length, titulo: frases.parcelas },
  { k: 'patrimonio', G: Patrimonio, titulo: frases.patrimonio },
];
const via = (l: Lancamento) => `${l.via === 'cartao' ? 'cartão' : 'débito'}${l.parcela ? `, ${l.parcela[0]} de ${l.parcela[1]}` : ''}`;
const comoLinhas = (ls: Lancamento[], abrir: (t: Tela) => void) => ls.map(l => ({ tocar: l.tipo === 'gasto' && l.origem ? () => abrir({ k: 'lancamento', id: l.origem! }) : undefined, nome: l.desc, nota: `${porExtenso(l.dia)}, ${via(l)}`, valor: brl(l.centavos) }));

function Detalhe({ k, sel, m, antes }: { k: Chave; sel?: string | number; m: Mes; antes: Mes | null }) {
  const [dia, setDia] = useState(typeof sel === 'number' ? sel : null), [cat, setCat] = useState(typeof sel === 'string' ? sel as Categoria : null);
  const [parte, setParte] = useState<number | null>(null), { abrir, estado } = useAcoes(), p = { m, antes, entrada: false, ordem: 0, alto: true };
  if (k === 'salario') {
    const partes = [['Entrou', m.entrou, ['salario', 'extra']], ['Contas', m.contas, ['conta']], ['Gastos na conta', m.debito, ['gasto']], ['Fatura do cartão', m.cartao, ['fatura']], [m.metas < 0 ? 'Voltou da reserva e metas' : 'Reserva e metas', m.metas, ['meta', 'guardado']]] as const;
    const ev = parte === null ? [] : estado.eventos.filter(v => v.dia >= m.chave && v.dia < m.chave + m.diasNoMes && (partes[parte][2] as readonly string[]).includes(v.tipo));
    return <><Salario {...p} />{parte === null ? <Linhas itens={[...partes.map(([nome, v], i) => ({ nome, valor: `${v < 0 ? '+' : ''}${brl(Math.abs(v))}`, tocar: v ? () => setParte(i) : undefined })), { nome: m.atual ? 'Resta' : 'Sobra', valor: `${m.sobra < 0 ? '−' : ''}${brl(Math.abs(m.sobra))}` }]} />
      : <><button type="button" class="mais" onClick={() => setParte(null)}>Ver todas as partes</button><h3 class="lista-t">{partes[parte][0]}, R$ {brl(Math.abs(partes[parte][1]))}</h3><Linhas itens={ev.map(v => ({ nome: v.nome, nota: `${v.dia > estado.hoje ? 'marcado para ' : ''}${porExtenso(v.dia)}`, valor: brl(Math.abs(v.centavos)) }))} /></>}</>;
  }
  if (k === 'ritmo') { let s = 0; return <><Ritmo {...p} /><Linhas itens={m.porDia.slice(0, m.ate).map((v, i) => ({ nome: porExtenso(m.chave + i), nota: `R$ ${brl(s += v)} no mês`, valor: brl(v) })).filter((_, i) => m.porDia[i]).reverse()} /></>; }
  if (k === 'onde') {
    const c = agrupar(m), some = CATEGORIAS.filter(n => m.categorias[n] && !c[n]);
    const ls = cat ? m.lista.filter(l => l.cat === cat || (cat === 'Outros' && some.includes(l.cat))) : [];
    return <><ParaOnde {...p} abrir={x => setCat(x as Categoria)} />
      {cat ? <><h3 class="lista-t">{cat}, R$ {brl(ls.reduce((s, l) => s + l.centavos, 0))}</h3><Linhas itens={comoLinhas(ls, abrir).reverse()} /></>
        : <Linhas itens={CATEGORIAS.filter(n => c[n]).sort((a, b) => c[b] - c[a]).map(n => ({ nome: n, nota: `${Math.round(c[n] / m.total * 100)}% dos gastos`, valor: brl(c[n]), tocar: () => setCat(n) }))} />}</>;
  }
  if (k === 'dias') {
    const d = dia ?? m.comprasPorDia.indexOf(Math.max(...m.comprasPorDia)), ls = m.lista.filter(l => l.dia === m.chave + d && !parcelaAntiga(l));
    return <><DiasQuentes {...p} abrir={x => x !== undefined && setDia(x as number)} /><h3 class="lista-t">{porExtenso(m.chave + d)}</h3>{ls.length ? <Linhas itens={comoLinhas(ls, abrir)} /> : <p class="nota">Nenhuma compra neste dia.</p>}</>;
  }
  if (k === 'parcelas') return <><Parcelas {...p} /><Linhas itens={(m.parcelas[0]?.itens.length ? m.parcelas[0] : m.parcelas[1])?.itens.map(l => ({ nome: l.desc, nota: `parcela ${l.parcela![0]} de ${l.parcela![1]}`, valor: brl(l.centavos) })) ?? []} /></>;
  return <><Patrimonio {...p} /><Linhas itens={[...m.patrimonio].reverse().map(x => ({ nome: nomeDoMes(x.mes), nota: x.divida ? `menos ${brl(x.divida)} a pagar no cartão` : undefined, valor: `${frases.liquido(x) < 0 ? '−' : ''}${brl(Math.abs(frases.liquido(x)))}` }))} /></>;
}

let jaEntrou = false;
export function Painel({ e }: { e: Estado }) {
  const chaves = useMemo(() => meses(e), [e.inicio, e.hoje]);
  const [i, setI] = useState(chaves.length - 1), [cheia, setCheia] = useState<{ k: Chave; sel?: string | number } | null>(null);
  const m = useMemo(() => resumo(e, chaves[i]), [e, i]);
  // Um mês que começou pela metade não serve de comparação.
  const antes = useMemo(() => { const a = i ? resumo(e, chaves[i - 1]) : null; return a?.completo ? a : null; }, [e, i]);
  const entrada = !jaEntrou, seletor = useRef<HTMLDivElement>(null);
  useEffect(() => { jaEntrou = true; }, []);
  useLayoutEffect(() => {
    const s = seletor.current!, b = s.children[i] as HTMLElement;
    s.scrollTo({ left: b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: jaEntrou && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  }, [i]);
  const atual = cheia && GRAFICOS.find(g => g.k === cheia.k)!;
  return <>
    <div class="tela painel">
      <h1 class="so-leitor">Painel</h1>
      <div class="meses-fixo"><div class="meses" ref={seletor} role="group" aria-label="Mês">{chaves.map((c: Dia, j) => <button key={c} aria-pressed={j === i} class={j === i ? 'on' : ''} onClick={() => setI(j)}>{frases.rotuloDoMes(c, e.hoje)}</button>)}</div></div>
      {!m.atual && (m.total || m.entrou || m.sobra) ? <Oferta mes={m.chave} /> : null}
      {!m.total && <div class="cartao"><h2>{m.atual ? 'Seus gastos aparecem aqui' : `Nenhum gasto em ${m.nome}`}</h2>{m.atual && <p class="leitura" style={{ marginBottom: 0 }}>Escreva o primeiro no campo abaixo, por exemplo mercado 80.</p>}</div>}
      {GRAFICOS.filter(g => !g.tem || g.tem(m)).map(({ k, G, solto, titulo }, n) => <section key={k} class={solto ? 'solto' : 'cartao'}>
        <h2><button onClick={() => setCheia({ k })}>{titulo(m, antes)}<span class="so-leitor">. Abrir em tela cheia</span></button></h2>
        <G m={m} antes={antes} entrada={entrada} ordem={n} abrir={sel => setCheia({ k, sel })} /></section>)}
    </div>
    {cheia && atual && <Folha titulo={atual.titulo(m, antes)} fechar={() => setCheia(null)}><Detalhe k={cheia.k} sel={cheia.sel} m={m} antes={antes} /></Folha>}
  </>;
}
