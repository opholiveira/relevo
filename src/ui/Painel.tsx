import type { FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { agrupar, DiasQuentes, ParaOnde, Parcelas, Patrimonio, Ritmo, Salario, type PropsGrafico } from '../graficos/painel';
import { nomeDoMes, porExtenso, type Dia } from '../regras/datas';
import { brl } from '../regras/dinheiro';
import * as frases from '../regras/frases';
import { CATEGORIAS, meses, parcelaAntiga, resumo, type Categoria, type Estado, type Lancamento, type Mes } from '../regras/modelo';
import { useAcoes, type Tela } from './acoes';
import { Folha, Linhas } from './Folha';

type Chave = 'salario' | 'ritmo' | 'onde' | 'dias' | 'parcelas' | 'patrimonio';
const GRAFICOS: { k: Chave; G: FunctionComponent<PropsGrafico>; solto?: boolean; titulo: (m: Mes, a: Mes | null) => string }[] = [
  { k: 'salario', G: Salario, titulo: frases.salario },
  { k: 'ritmo', G: Ritmo, titulo: frases.ritmo },
  { k: 'onde', G: ParaOnde, solto: true, titulo: frases.categorias },
  { k: 'dias', G: DiasQuentes, titulo: frases.diasQuentes },
  { k: 'parcelas', G: Parcelas, titulo: frases.parcelas },
  { k: 'patrimonio', G: Patrimonio, titulo: frases.patrimonio },
];
const via = (l: Lancamento) => `${l.via === 'cartao' ? 'cartão' : 'débito'}${l.parcela ? `, ${l.parcela[0]} de ${l.parcela[1]}` : ''}`;
const comoLinhas = (ls: Lancamento[], abrir: (t: Tela) => void) => ls.map(l => ({ tocar: l.tipo === 'gasto' && l.origem ? () => abrir({ k: 'lancamento', id: l.origem! }) : undefined, nome: l.desc, nota: `${porExtenso(l.dia)}, ${via(l)}`, valor: brl(l.centavos) }));

function Detalhe({ k, sel, m, antes }: { k: Chave; sel?: string | number; m: Mes; antes: Mes | null }) {
  const [dia, setDia] = useState(typeof sel === 'number' ? sel : null), [cat, setCat] = useState(typeof sel === 'string' ? sel as Categoria : null);
  const { abrir } = useAcoes(), p = { m, antes, entrada: false, ordem: 0, alto: true };
  if (k === 'salario') return <><Salario {...p} /><Linhas itens={[['Entrou', m.entrou], ['Contas', m.contas], ['Gastos na conta', m.debito], ['Fatura do cartão', m.cartao], ['Metas', m.metas], ['Sobra', m.sobra]].map(([n, v]) => ({ nome: n as string, valor: brl(v as number) }))} /></>;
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
  return <><Patrimonio {...p} /><Linhas itens={[...m.patrimonio].reverse().map(x => ({ nome: nomeDoMes(x.mes), nota: x.divida ? `menos ${brl(x.divida)} a pagar no cartão` : undefined, valor: brl(frases.liquido(x)) }))} /></>;
}

let jaEntrou = false;
export function Painel({ e }: { e: Estado }) {
  const chaves = useMemo(() => meses(e), [e.inicio, e.hoje]);
  const [i, setI] = useState(chaves.length - 1), [cheia, setCheia] = useState<{ k: Chave; sel?: string | number } | null>(null);
  const todos = useMemo(() => chaves.map(k => resumo(e, k)), [e]);
  const m = todos[i], antes = todos[i - 1] ?? null, entrada = !jaEntrou, seletor = useRef<HTMLDivElement>(null);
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
      {GRAFICOS.map(({ k, G, solto, titulo }, n) => <section key={k} class={solto ? 'solto' : 'cartao'}>
        <h2><button onClick={() => setCheia({ k })}>{titulo(m, antes)}<span class="so-leitor">. Abrir em tela cheia</span></button></h2>
        <G m={m} antes={antes} entrada={entrada} ordem={n} abrir={sel => setCheia({ k, sel })} /></section>)}
    </div>
    {cheia && atual && <Folha titulo={atual.titulo(m, antes)} fechar={() => setCheia(null)}><Detalhe k={cheia.k} sel={cheia.sel} m={m} antes={antes} /></Folha>}
  </>;
}
