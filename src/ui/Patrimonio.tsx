import { useEffect } from 'preact/hooks';
import { Patrimonio as Grafico } from '../graficos/painel';
import { inicioDoMes, porExtenso, type Dia } from '../regras/datas';
import { brl, inteiro } from '../regras/dinheiro';
import * as frases from '../regras/frases';
import { andamento, contribuicao, valorDe, type Andamento } from '../regras/metas';
import { custoDeVida, investidoEm, mesesDeReserva, nomesInvestidos, patrimonioEm, resumo, type Estado } from '../regras/modelo';
import { useAcoes } from './acoes';
import { Linhas } from './Folha';
import { mesEAno, nomeInv } from './FolhasPatrimonio';
import { Icone } from './icones';

let jaEntrou = false;
const comVirgula = (n: number) => String(n).replace('.', ',');

/** Um bloco por mês de custo de vida. Cheio é mês garantido. */
function Blocos({ n }: { n: number }) {
  const total = Math.min(12, Math.max(6, Math.ceil(n)));
  return <div class="blocos" aria-hidden="true">{Array.from({ length: total }, (_, i) => { const p = Math.max(0, Math.min(1, n - i)); return <i key={i} class={p === 1 ? 'cheio' : ''}>{p > 0 && <b style={{ width: `${p * 100}%` }} />}</i>; })}</div>;
}

const situacao = ({ meta: m, falta, porMes, chega, precisa }: Andamento, hoje: Dia) => {
  if (!falta) return 'Completa. O dinheiro está separado.';
  const prazo = m.prazo !== undefined ? mesEAno(m.prazo) : '';
  if (m.prazo !== undefined && m.prazo < hoje) return `O prazo era ${prazo}. Toque para escolher outro.`;
  if (!porMes) return precisa ? `Para chegar em ${prazo}, guarde R$ ${brl(precisa)} por mês.` : 'Sem valor por mês. Toque para escolher um.';
  if (!chega) return `No ritmo de R$ ${brl(porMes)} por mês, demora mais de 50 anos.`;
  return m.prazo !== undefined && chega > m.prazo ? `Neste ritmo chega em ${mesEAno(chega)}. Para ${prazo}, seriam R$ ${brl(precisa!)} por mês.` : `R$ ${brl(porMes)} por mês, completa em ${mesEAno(chega)}.`;
};

export function Patrimonio({ e }: { e: Estado }) {
  const { doc, abrir } = useAcoes(), c = doc.cadastro, m = resumo(e, inicioDoMes(e.hoje)), p = patrimonioEm(e, e.hoje), nomes = nomesInvestidos(c), entrada = !jaEntrou;
  useEffect(() => { jaEntrou = true; }, []);
  const custo = custoDeVida(e), n = mesesDeReserva(e), r = contribuicao(c, e.hoje), metas = c.metas.map(x => andamento(c, e, x)), faltam = metas.reduce((s, x) => s + x.falta, 0), abertas = metas.filter(x => x.falta), nada = !p.reserva && !r && !metas.length && !nomes.length;
  const inv = nomes.map(nome => ({ nome, vale: investidoEm(e, e.hoje, nome), dia: c.investimentos.filter(x => (x.nome ?? '') === nome).reduce<Dia | null>((d, x) => d === null || x.dia > d ? x.dia : d, null) }));
  return <div class="tela comp patr">
    <h1>{frases.patrimonio(m)}</h1>
    <Grafico m={m} antes={null} entrada={entrada} ordem={0} alto />
    {nada && <div class="cartao vazio"><h2>Coloque aqui o que você já tem guardado</h2><p>O patrimônio soma a conta, a reserva, as metas e os investimentos, e desconta o cartão.</p></div>}
    <section class="solto"><button class="titulo" onClick={() => abrir({ k: 'reserva' })}><h2>{!p.reserva ? 'Nenhuma reserva ainda' : n === null ? `R$ ${inteiro(p.reserva)} na reserva` : n < 1 ? 'A reserva cobre menos de um mês' : `A reserva cobre ${comVirgula(n)} ${n < 2 ? 'mês' : 'meses'} do seu custo de vida`}</h2><Icone n="depois" s={18} /></button>
      {p.reserva > 0 && n !== null && <Blocos n={n} />}
      <p class="leitura">{!p.reserva ? 'Toque para dizer quanto há ou quanto guardar por mês.' : <>{custo ? <><b>R$ {brl(p.reserva)}</b>{`, e um mês custa R$ ${brl(custo)}. `}</> : 'Depois de um mês completo de uso, mostro quantos meses ela cobre. '}{r ? `Entram R$ ${brl(valorDe(r))} por mês.` : ''}</>}</p></section>
    {metas.length > 0 && <section class="solto"><h2>{!abertas.length ? metas.length === 1 ? `${metas[0].meta.nome}: meta completa` : 'Todas as metas completas' : abertas.length === 1 ? `Faltam R$ ${inteiro(faltam)} para ${abertas[0].meta.nome}` : `Faltam R$ ${inteiro(faltam)} para ${abertas.length} metas`}</h2>
      <ul class="metas">{metas.map(x => <li key={x.meta.id}><button onClick={() => abrir({ k: 'meta', id: x.meta.id })}>
        <span class="raia-t"><b>{x.meta.nome}</b><span><strong>{brl(x.tem)}</strong> de {inteiro(x.meta.alvo)}</span></span>
        <span class="trilha" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(1, x.tem / x.meta.alvo)) * 100}%` }} /></span><small>{situacao(x, e.hoje)}</small></button></li>)}</ul></section>}
    {inv.length > 0 && <section class="solto"><h2>R$ {inteiro(p.investimentos)} investidos</h2><ul class="repete">{inv.map(x => <li key={x.nome}><button class="evento" onClick={() => abrir({ k: 'investimento', nome: x.nome })}><p>{nomeInv(x.nome)}<small>{x.dia === null ? 'nenhum valor informado' : `atualizado em ${porExtenso(x.dia)}`}</small></p><b>{brl(x.vale)}</b><span class="seta"><Icone n="depois" s={16} /></span></button></li>)}</ul></section>}
    <div class="solto criar"><button onClick={() => abrir({ k: 'meta' })}>Criar meta</button><button onClick={() => abrir({ k: 'investimento' })}>Novo investimento</button></div>
    {!nada && <section class="solto"><h2>De onde vem o total</h2><Linhas itens={[{ nome: 'Conta', valor: `${p.contas < 0 ? '−' : ''}${brl(Math.abs(p.contas))}` }, ...([['Reserva', p.reserva], ['Metas', p.metas], ['Investimentos', p.investimentos]] as const).filter(x => x[1]).map(([nome, v]) => ({ nome, valor: brl(v) })), ...(p.divida ? [{ nome: 'Cartão a pagar', nota: 'Fatura e parcelas que faltam', valor: `−${brl(p.divida)}` }] : []), { nome: 'Patrimônio', valor: `${frases.liquido({ ...p, mes: 0 }) < 0 ? '−' : ''}${brl(Math.abs(frases.liquido({ ...p, mes: 0 })))}` }]} /></section>}
  </div>;
}
