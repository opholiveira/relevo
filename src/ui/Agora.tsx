import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { LinhaDoTempo } from '../graficos/LinhaDoTempo';
import { diaDaSemana, porExtenso, type Dia } from '../regras/datas';
import { brl, inteiro } from '../regras/dinheiro';
import { explicar, quando } from '../regras/frases';
import { saldoEm, type Estado, type Evento } from '../regras/modelo';
import { Icone } from './icones';

/** Enquanto o dedo anda, cada algarismo fica em uma casa fixa e o número não treme. */
function Numero({ texto, fixo }: { texto: string; fixo: boolean }) {
  const t = texto.length <= 3 ? 104 : texto.length <= 5 ? 88 : 74;
  return <span class={`numero${fixo ? ' fixo' : ''}`} style={{ fontSize: `${t}px` }}>{[...texto].map((c, i) => <i key={texto.length - i} class={/\d/.test(c) ? 'n' : 'p'}>{c}</i>)}</span>;
}

function LinhaEvento({ v, hoje, aberto, alternar }: { v: Evento; hoje: Dia; aberto: boolean; alternar: () => void }) {
  const varios = v.itens.length > 1, sobe = v.centavos > 0;
  return <li>
    <button class="evento" onClick={alternar} aria-expanded={aberto}>
      <Icone n={v.tipo} s={20} /><p>{v.nome}<small>{quando(v.dia, hoje) === porExtenso(v.dia) ? `${diaDaSemana(v.dia)}, ${porExtenso(v.dia)}` : `${quando(v.dia, hoje)}, ${diaDaSemana(v.dia)}`}</small></p>
      <b>{sobe ? '+' : ''}{brl(Math.abs(v.centavos))}</b><span class={`seta${aberto ? ' vira' : ''}`}><Icone n="abre" s={16} /></span>
    </button>
    {aberto && <div class="detalhe">{varios
      ? <ul>{[...v.itens].sort((a, b) => b.centavos - a.centavos).map(l => <li key={l.id}><span>{l.desc}{l.parcela && ` ${l.parcela[0]} de ${l.parcela[1]}`}</span><span>{brl(l.centavos)}</span></li>)}</ul>
      : <p>{v.tipo === 'gasto' ? `${v.itens[0].cat}, pago na conta.` : v.tipo === 'meta' ? 'Vai da conta para a reserva.' : sobe ? 'Entra na conta.' : 'Sai da conta neste dia.'}</p>}</div>}
  </li>;
}

export function Agora({ e }: { e: Estado }) {
  const [dia, setDia] = useState(e.hoje), [porque, setPorque] = useState(false), [aberto, setAberto] = useState<string | null>(null);
  const rola = useRef<HTMLDivElement>(null);
  const eHoje = dia === e.hoje, l = e.livre;
  useEffect(() => { if (!eHoje) setPorque(false); }, [eHoje]);

  const { titulo, lista } = useMemo(() => {
    const doDia = e.eventos.filter(v => v.dia === dia);
    if (dia !== e.hoje && doDia.length) return { titulo: null, lista: doDia };
    const prox = e.eventos.filter(v => v.dia > dia && v.dia <= e.fim && v.tipo !== 'gasto').slice(0, 2);
    return { titulo: eHoje ? null : 'Nada neste dia. Depois vem:', lista: [...(eHoje ? doDia : []), ...prox] };
  }, [e, dia]);

  const muda = (d: Dia, tocou: boolean) => {
    setDia(d);
    const grande = tocou ? e.eventos.filter(v => v.dia === d).sort((a, b) => Math.abs(b.centavos) - Math.abs(a.centavos))[0] : null;
    setAberto(grande && d !== e.hoje ? grande.id : null);
  };
  const passo = (n: number) => muda(Math.max(e.inicio, Math.min(e.fim, dia + n)), false);
  const saldo = saldoEm(e, dia), falta = eHoje && l.falta;

  return <div class="tela agora" ref={rola}>
    <header class="topo"><h1>{eHoje ? `Hoje, ${porExtenso(dia)}` : <>{diaDaSemana(dia).slice(0, 3)}, {porExtenso(dia)}</>}</h1>
      <div class="setas">{!eHoje && <button class="volta" onClick={() => muda(e.hoje, false)}>Hoje</button>}
        <button onClick={() => passo(-1)} disabled={dia <= e.inicio} aria-label="Dia anterior"><Icone n="antes" s={20} /></button>
        <button onClick={() => passo(1)} disabled={dia >= e.fim} aria-label="Próximo dia"><Icone n="depois" s={20} /></button></div></header>
    <button class="heroi" onClick={() => eHoje && setPorque(!porque)} aria-expanded={eHoje ? porque : undefined}
      aria-label={eHoje ? `R$ ${inteiro(l.livre)} livres para hoje. Explicar a conta` : `Saldo de R$ ${inteiro(saldo)}`}>
      <sup>R$</sup><Numero texto={inteiro(eHoje ? l.livre : saldo)} fixo={!eHoje} />
    </button>
    <p class={`sub${falta ? ' alerta' : ''}`} aria-live="polite">
      {eHoje ? falta && !porque ? <><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l10 18H2z" fill="#FF6A4D" /><path d="M12 10v5M12 17.5v.5" stroke="#12132A" stroke-width="2.4" stroke-linecap="round" /></svg>Faltam R$ {inteiro(falta.centavos)} {falta.dia === e.hoje ? 'hoje' : `em ${porExtenso(falta.dia)}`}</>
        : porque ? explicar(e) : l.passou ? `livres. Hoje passou R$ ${inteiro(l.passou)} do limite` : 'livres para hoje'
        : dia > e.hoje ? 'de saldo previsto' : 'de saldo no fim do dia'}
    </p>
    <LinhaDoTempo e={e} dia={dia} aoMudar={muda} />
    <label class="so-leitor">Dia da linha do tempo
      <input type="range" min={e.inicio} max={e.fim} value={dia} aria-valuetext={`${porExtenso(dia)}, saldo de R$ ${inteiro(saldo)}`} onInput={ev => muda(+ev.currentTarget.value, false)} /></label>
    <section class="cartao eventos">{titulo && <p class="nada">{titulo}</p>}
      <ul>{lista.map(v => <LinhaEvento key={v.id} v={v} hoje={e.hoje} aberto={aberto === v.id} alternar={() => setAberto(aberto === v.id ? null : v.id)} />)}</ul></section>
  </div>;
}
