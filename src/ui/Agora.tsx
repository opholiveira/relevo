import { useMemo, useState } from 'preact/hooks';
import { LinhaDoTempo } from '../graficos/LinhaDoTempo';
import { diaDaSemana, porExtenso, type Dia } from '../regras/datas';
import { brl, inteiro } from '../regras/dinheiro';
import { paraFechar } from '../regras/fechamento';
import { quando } from '../regras/frases';
import { saldoEm, type Estado, type Evento } from '../regras/modelo';
import { mudaCadastro, useAcoes } from './acoes';
import { Icone } from './icones';
import { Oferta } from './Fechamento';
import { diasSemBackup } from './Telas';

/** Enquanto o dedo anda, cada algarismo fica em uma casa fixa e o número não treme. */
function Numero({ centavos, fixo }: { centavos: number; fixo: boolean }) {
  const texto = `${centavos < 0 ? '−' : ''}${inteiro(Math.abs(centavos))}`, n = texto.length, t = n <= 3 ? 104 : n <= 5 ? 84 : n <= 6 ? 72 : n <= 7 ? 60 : 46;
  return <span class={`numero${fixo ? ' fixo' : ''}`} style={{ fontSize: `${t}px` }}>{[...texto].map((c, i) => <i key={n - i} class={/\d/.test(c) ? 'n' : c === '.' ? 'p' : 'm'}>{c}</i>)}<small>,{brl(centavos).slice(-2)}</small></span>;
}

/** Um extra que ainda não chegou aparece na lista como os outros eventos. */
type Item = Evento & { previsto?: boolean };

function LinhaEvento({ v, hoje, aberto, alternar }: { v: Item; hoje: Dia; aberto: boolean; alternar: () => void }) {
  const { abrir, muda } = useAcoes(), varios = v.itens.length > 1, sobe = v.centavos > 0, l = v.itens[0], origem = l?.origem;
  const recebi = () => muda(mudaCadastro(c => ({ extras: c.extras.map(x => x.id === v.id ? { ...x, recebidoEm: hoje } : x) })), `${v.nome} entrou no saldo`);
  const edita = v.previsto || v.tipo === 'extra' ? () => abrir({ k: 'lancamento', id: origem ?? v.id }) : v.tipo === 'gasto' ? () => abrir({ k: 'lancamento', id: origem! })
    : v.tipo === 'salario' || v.tipo === 'conta' || v.tipo === 'meta' ? () => abrir({ k: 'regra', id: origem!, mes: +l.id.split(':').pop()! }) : null;
  const data = quando(v.dia, hoje) === porExtenso(v.dia) ? `${diaDaSemana(v.dia)}, ${porExtenso(v.dia)}` : `${quando(v.dia, hoje)}, ${diaDaSemana(v.dia)}`;
  return <li>
    <button class={`evento${v.previsto ? ' previsto' : ''}`} onClick={alternar} aria-expanded={aberto}>
      <Icone n={v.tipo === 'guardado' ? 'meta' : v.tipo} s={20} /><p>{v.nome}<small>{v.previsto ? `a receber, ${v.dia < hoje ? `era para ${porExtenso(v.dia)}` : quando(v.dia, hoje)}` : data}</small></p>
      <b>{sobe ? '+' : v.tipo === 'ajuste' ? '−' : ''}{brl(Math.abs(v.centavos))}</b><span class={`seta${aberto ? ' vira' : ''}`}><Icone n="abre" s={16} /></span>
    </button>
    {aberto && <div class="detalhe">{v.tipo === 'fatura'
      ? <ul>{[...v.itens].sort((a, b) => b.centavos - a.centavos).map(l => { const c = <><span>{l.desc}{l.parcela && ` ${l.parcela[0]} de ${l.parcela[1]}`}</span><span>{brl(l.centavos)}</span></>; return <li key={l.id}>{l.tipo === 'gasto' ? <button onClick={() => abrir({ k: 'lancamento', id: l.origem! })}>{c}</button> : c}</li>; })}</ul>
      : <p>{v.previsto ? 'Só entra no saldo quando você marcar como recebido.' : v.tipo === 'gasto' ? `${l.cat}, pago na conta.` : v.tipo === 'meta' || v.tipo === 'guardado' ? `${sobe ? 'Voltou para a conta' : 'Sai da conta e continua sendo seu'}. Está na tela Patrimônio.` : v.tipo === 'ajuste' ? v.nome === 'Correção do saldo' ? 'Você corrigiu o saldo neste dia. Não é gasto nem entrada.' : 'Mexe no saldo, mas não é gasto nem entrada.' : sobe ? 'Entra na conta.' : 'Sai da conta neste dia.'}</p>}
      {(edita || v.previsto) && !varios && v.tipo !== 'fatura' && <div class="botoes">{v.previsto && <button class="forte" onClick={recebi}>Já recebi</button>}{edita && <button onClick={edita}>Editar</button>}</div>}</div>}
  </li>;
}

export function Agora({ e }: { e: Estado }) {
  const { doc, exemplo, abrir } = useAcoes();
  const [dia, setDia] = useState(e.hoje), [aberto, setAberto] = useState<string | null>(null);
  const eHoje = dia === e.hoje;

  const { titulo, lista } = useMemo(() => {
    const previstos: Item[] = e.dados.previstos.map(p => ({ id: p.id, dia: p.dia, centavos: p.centavos, nome: p.desc, tipo: 'extra', itens: [], previsto: true }));
    const doDia: Item[] = [...e.eventos, ...previstos].filter(v => v.dia === dia);
    if (!eHoje && doDia.length) return { titulo: null, lista: doDia };
    const atrasados = eHoje ? previstos.filter(p => p.dia < e.hoje) : [];
    const prox = [...e.eventos, ...previstos].filter(v => v.dia > dia && v.dia <= e.fim && v.tipo !== 'gasto').sort((a, b) => a.dia - b.dia)
      // O mesmo compromisso do mês que vem não precisa aparecer junto com o deste.
      .filter((v, i, t) => t.findIndex(x => x.nome === v.nome && x.tipo === v.tipo) === i).slice(0, 2);
    return { titulo: eHoje ? null : prox.length ? 'Nada neste dia. Depois vem:' : 'Nada neste dia.', lista: [...atrasados, ...(eHoje ? doDia : []), ...prox] };
  }, [e, dia]);

  const muda = (d: Dia, tocou: boolean) => {
    setDia(d);
    const grande = tocou ? e.eventos.filter(v => v.dia === d).sort((a, b) => Math.abs(b.centavos) - Math.abs(a.centavos))[0] ?? e.dados.previstos.find(p => p.dia === d) : null;
    setAberto(grande && d !== e.hoje ? grande.id : null);
  };
  const passo = (n: number) => muda(Math.max(e.inicio, Math.min(e.fim, dia + n)), false);
  const saldo = saldoEm(e, dia), falta = eHoje && e.falta, fecha = eHoje ? paraFechar(e, doc.fechado) : null, atraso = !exemplo && diasSemBackup(doc, e.hoje) >= 7;

  return <div class="tela agora">
    <header class="topo"><h1>{eHoje ? `Hoje, ${porExtenso(dia)}` : <>{diaDaSemana(dia).slice(0, 3)}, {porExtenso(dia)}</>}</h1>
      <div class="setas">{eHoje ? <button onClick={() => abrir({ k: 'ajustes' })} aria-label="Ajustes"><Icone n="ajustes" s={21} /></button> : <button class="volta" onClick={() => muda(e.hoje, false)}>Hoje</button>}
        <button onClick={() => passo(-1)} disabled={dia <= e.inicio} aria-label="Dia anterior"><Icone n="antes" s={20} /></button>
        <button onClick={() => passo(1)} disabled={dia >= e.fim} aria-label="Próximo dia"><Icone n="depois" s={20} /></button></div></header>
    <p class="heroi" aria-label={`Saldo de R$ ${brl(saldo)}`}><sup aria-hidden="true">R$</sup><Numero centavos={saldo} fixo={!eHoje} /></p>
    <div class={`sub${falta ? ' alerta' : ''}`}><p aria-live="polite">
      {falta ? <><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l10 18H2z" fill="#FF6A4D" /><path d="M12 10v5M12 17.5v.5" stroke="#12132A" stroke-width="2.4" stroke-linecap="round" /></svg>{falta.dia === e.hoje ? 'Sua conta está negativa' : `Faltam R$ ${inteiro(falta.centavos + 99)} em ${porExtenso(falta.dia)}`}</>
        : eHoje ? 'de saldo' : dia > e.hoje ? 'de saldo previsto' : 'de saldo no fim do dia'}</p>
      {eHoje && <button onClick={() => abrir({ k: 'saldo' })} aria-label="Corrigir saldo">Corrigir</button>}</div>
    <LinhaDoTempo e={e} dia={dia} aoMudar={muda} />
    <label class="so-leitor">Dia da linha do tempo
      <input type="range" min={e.inicio} max={e.fim} value={dia} aria-valuetext={`${porExtenso(dia)}, saldo de R$ ${inteiro(saldo)}`} onInput={ev => muda(+ev.currentTarget.value, false)} /></label>
    {fecha !== null && <Oferta mes={fecha} dispensar />}
    <section class="cartao eventos">{titulo && <p class="nada">{titulo}</p>}
      {lista.length ? <ul>{lista.map(v => <LinhaEvento key={v.id} v={v} hoje={e.hoje} aberto={aberto === v.id} alternar={() => setAberto(aberto === v.id ? null : v.id)} />)}</ul> : eHoje && <p class="nada">Escreva um gasto no campo abaixo, por exemplo mercado 80.</p>}</section>
    {eHoje && atraso && <button class="lembrete" onClick={() => abrir({ k: 'backup' })}>{doc.ultimoBackup === null ? 'Você ainda não fez backup.' : `Último backup há ${diasSemBackup(doc, e.hoje)} dias.`} <b>Fazer agora</b></button>}
  </div>;
}
