import { useId, useState } from 'preact/hooks';
import { COR } from '../graficos/painel';
import { faturas, cartoesAtivos, parceladas, proximos, repetidas, type Fatura, type Parcelada } from '../regras/compromissos';
import { diaDaSemana, inicioDoMes, MESES, nomeDoMes, partes, porExtenso, somaMeses, type Dia } from '../regras/datas';
import { brl, inteiro } from '../regras/dinheiro';
import type { Cartao } from '../regras/fatura';
import { quando } from '../regras/frases';
import { limiteDoCartao, type Estado, type Evento } from '../regras/modelo';
import { useAcoes } from './acoes';
import { useToque } from './gesto';
import { Icone } from './icones';

const DIAS = 30, LARG = 390, PASSO = (LARG - 40) / DIAS;
const abrev = (m: Dia) => MESES[partes(m).m - 1].slice(0, 3);

/** Trinta dias em uma régua: colunas para o que sai, todas na mesma escala, e um marco tracejado onde entra dinheiro. */
function Regua({ e, eventos }: { e: Estado; eventos: Evento[] }) {
  const uid = useId();
  const saidas = eventos.filter(v => v.centavos < 0), primeiro = saidas[0] ?? eventos[0];
  const [toque, setToque] = useState<Dia | null>(null), dia = toque ?? primeiro?.dia ?? e.hoje + 1;
  const total = (d: Dia, s: 1 | -1) => eventos.filter(v => v.dia === d && Math.sign(v.centavos) === s).reduce((a, v) => a + Math.abs(v.centavos), 0);
  const dias = Array.from({ length: DIAS }, (_, i) => ({ d: e.hoje + 1 + i, entra: total(e.hoje + 1 + i, 1), sai: total(e.hoje + 1 + i, -1) }));
  const maior = Math.max(1, ...dias.map(x => x.sai)), y0 = 176, k = 128 / maior;
  const x = (d: Dia) => 20 + (d - e.hoje - 1) * PASSO, alt = (c: number) => c ? Math.max(4, c * k) : 0;
  // Escreve o valor nas maiores colunas, sem deixar um número encostar no outro nem em um marco.
  const escritos = new Set<Dia>();
  for (const q of [...dias].filter(q => q.sai >= maior * .12).sort((a, b) => b.sai - a.sai)) if ([...escritos].every(d => Math.abs(d - q.d) > 3) && dias.every(o => !o.entra || o.d === q.d || Math.abs(o.d - q.d) > 1)) escritos.add(q.d);
  const acha = (px: number, r: number) => e.hoje + 1 + Math.max(0, Math.min(DIAS - 1, Math.floor((px * LARG / r - 20) / PASSO)));
  const ref = (px: number) => acha(px, document.getElementById(`${uid}r`)!.clientWidth);
  const g = useToque({ aoPassar: px => setToque(ref(px)), aoTocar: px => {
    // Um toque escolhe o dia com movimento mais perto do dedo.
    const d = ref(px), v = [...eventos].sort((a, b) => Math.abs(a.dia - d) - Math.abs(b.dia - d))[0];
    setToque(v && Math.abs(v.dia - d) <= 2 ? v.dia : d);
  } });
  const doDia = eventos.filter(v => v.dia === dia), soma = doDia.reduce((a, v) => a + v.centavos, 0);
  return <div class="regua">
    <p class="leitura" aria-live="polite"><b>{doDia.length ? doDia.map(v => v.nome).join(', ') : 'Nada'}</b><span>{quando(dia, e.hoje) === porExtenso(dia) ? `${diaDaSemana(dia)}, ${porExtenso(dia)}` : `${quando(dia, e.hoje)}, ${diaDaSemana(dia)}`}</span>{!!doDia.length && <strong>{soma > 0 ? '+' : ''}{brl(soma > 0 ? soma : -soma)}</strong>}</p>
    <svg id={`${uid}r`} class="g" viewBox={`0 0 ${LARG} 200`} {...g} aria-hidden="true">
      <defs><linearGradient id={`${uid}s`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y0 - 128} y2={y0}><stop offset="0" stop-color="#A77BFF" /><stop offset="1" stop-color="#4159E6" /></linearGradient><linearGradient id={`${uid}t`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y0 - 128} y2={y0}><stop offset="0" stop-color="#D6F1FF" /><stop offset="1" stop-color="#5B8DFF" /></linearGradient></defs>
      {dias.filter(q => q.entra).map(({ d, entra }) => { const meio = x(d) + PASSO / 2, fim = meio > 300; return <g key={`e${d}`}>
        <path d={`M${meio} 10V${y0 - alt(total(d, -1)) - 3}`} stroke="#A9E4FF" stroke-width={d === dia ? 2.5 : 1.5} stroke-dasharray="2 5" stroke-linecap="round" /><circle cx={meio} cy="10" r={d === dia ? 5 : 4} fill="#A9E4FF" />
        <text x={meio + (fim ? -11 : 11)} y="15" text-anchor={fim ? 'end' : 'start'} class="num" fill="#A9E4FF">+{inteiro(entra)}</text></g>; })}
      {dias.map(({ d, sai }) => <g key={d}>
        {sai > 0 ? <rect x={x(d) + 1} y={y0 - alt(sai)} width={PASSO - 2} height={alt(sai)} rx={Math.min(4.5, alt(sai) / 2)} fill={`url(#${uid}${d === dia ? 't' : 's'})`} /> : <rect x={x(d) + 1} y={y0 - 2} width={PASSO - 2} height="2" rx="1" fill={d === dia ? '#fff' : '#33385F'} />}
        {escritos.has(d) && <text x={x(d) + PASSO / 2} y={y0 - alt(sai) - 7} text-anchor="middle" class="num">{inteiro(sai)}</text>}
        {(partes(d).d === 1 || partes(d).d % 5 === 0 && partes(d).d < 30) && <text x={x(d) + PASSO / 2} y="196" text-anchor="middle" class="eixo">{partes(d).d === 1 ? abrev(d) : partes(d).d}</text>}
      </g>)}
    </svg>
    <label class="so-leitor">Dia<input type="range" min={e.hoje + 1} max={e.hoje + DIAS} value={dia} aria-valuetext={`${porExtenso(dia)}, ${doDia.length ? doDia.map(v => `${v.nome}, ${v.centavos > 0 ? 'entra' : 'sai'} R$ ${brl(Math.abs(v.centavos))}`).join('; ') : 'nada'}`} onInput={ev => setToque(+ev.currentTarget.value)} /></label>
  </div>;
}

export const textoDaFatura = (f: Fatura, hoje: Dia) => f.estado === 'aberta' ? `fecha ${f.fecha - hoje < 7 ? quando(f.fecha, hoje) : `em ${porExtenso(f.fecha)}`}, vence em ${porExtenso(f.vence)}`
  : f.estado === 'fechada' ? `fechada, vence ${f.vence - hoje < 7 ? quando(f.vence, hoje) : `em ${porExtenso(f.vence)}`}` : `vence em ${porExtenso(f.vence)}`;

/** Quanto do limite está ocupado: a fatura de agora, as próximas parcelas e o que resta. */
export function Limite({ e, cartao, fs }: { e: Estado; cartao: Cartao; fs: Fatura[] }) {
  if (!cartao.limite) return null;
  const { usado, disponivel } = limiteDoCartao(e, cartao.id), agora = Math.min(usado, fs.filter(f => f.estado !== 'futura').reduce((s, f) => s + f.ateHoje, 0)), base = Math.max(cartao.limite, usado), p = (c: number) => `${Math.max(0, c) / base * 100}%`;
  return <div class="limite"><div class="trilho" aria-hidden="true"><i style={{ width: p(agora), background: 'linear-gradient(90deg, #4C7DFF, #8A6BFF)' }} /><i style={{ width: p(usado - agora), background: '#4A4F95' }} /></div>
    <p><span>{usado > agora ? `R$ ${inteiro(usado - agora)} em parcelas` : `R$ ${inteiro(usado)} usados`}</span><span>{disponivel < 0 ? `R$ ${inteiro(-disponivel)} acima do limite` : `R$ ${inteiro(disponivel)} disponíveis`}</span></p></div>;
}

function PainelCartao({ e, cartao }: { e: Estado; cartao: Cartao }) {
  const { doc, abrir } = useAcoes(), fs = faturas(doc.cadastro, e.hoje, cartao), f = fs[0];
  return <button class="cartao fatura" onClick={() => abrir({ k: 'faturas', id: cartao.id })}>
    <span class="fatura-t"><span>{cartao.nome === 'Cartão' ? 'Fatura do cartão' : cartao.nome}</span><Icone n="depois" s={18} /></span>
    <span class="grande"><small>R$</small>{inteiro(f.total)}<small>,{brl(f.total).slice(-2)}</small></span>
    <span class="fatura-n">{textoDaFatura(f, e.hoje).replace(/^./, l => l.toUpperCase())}</span>
    <Limite e={e} cartao={cartao} fs={fs} />
  </button>;
}

/** Uma raia por compra e um bloco por parcela. A altura do bloco é o valor. */
function Raias({ ps, abrir }: { ps: Parcelada[]; abrir: (id: string) => void }) {
  const de = Math.min(...ps.map(p => p.primeiro)), ate = Math.max(...ps.map(p => p.ultimo)), meses: Dia[] = [];
  for (let m = de; m <= ate; m = somaMeses(m, 1)) meses.push(m);
  const n = meses.length, max = Math.max(...ps.map(p => p.proxima.centavos)), cada = Math.ceil(n / 7), i = (m: Dia) => meses.indexOf(m);
  return <div class="raias">
    <div class="raias-m" aria-hidden="true">{meses.map((m, k) => <span key={m} style={{ width: `${100 / n}%` }}>{k % cada === 0 ? abrev(m) : ''}</span>)}</div>
    <ul>{ps.map(p => <li key={p.compra.id}><button onClick={() => abrir(p.compra.id)} aria-label={`${p.compra.desc}, R$ ${brl(p.proxima.centavos)} por mês, faltam ${p.faltam}, última em ${nomeDoMes(p.ultimo)} de ${partes(p.ultimo).a}`}>
      <span class="raia-t"><b>{p.compra.desc}</b><span>{p.faltam === 1 ? 'última de ' : `mais ${p.faltam}x de `}<strong>{brl(p.proxima.centavos)}</strong></span></span>
      <span class="raia" style={{ height: `${Math.max(6, p.proxima.centavos / max * 30)}px` }}>{meses.map((m, k) => <i key={m} style={k >= i(p.primeiro) && k <= i(p.ultimo) ? { background: COR[p.compra.cat][0] } : {}} />)}</span>
    </button></li>)}</ul>
  </div>;
}

export function Compromissos({ e }: { e: Estado }) {
  const { doc, abrir } = useAcoes(), c = doc.cadastro, p = proximos(e, DIAS), ps = parceladas(c, e);
  const contas = [...repetidas(c, e.hoje, 'conta'), ...repetidas(c, e.hoje, 'meta')].sort((a, b) => a.proxima.dia - b.proxima.dia), salarios = repetidas(c, e.hoje, 'salario');
  // Cartão encerrado continua aqui enquanto houver o que pagar.
  const ativos = cartoesAtivos(c), cartoes = c.cartoes.filter(k => ativos.includes(k) || faturas(c, e.hoje, k).some(f => f.total > 0));
  const porMes = contas.reduce((s, x) => s + x.proxima.centavos, 0), ultima = ps.length ? Math.max(...ps.map(x => x.ultimo)) : 0, vazio = !contas.length && !cartoes.length;
  const como = (via: string, id?: string) => via !== 'cartao' ? 'débito' : cartoes.length > 1 ? c.cartoes.find(k => k.id === id)?.nome ?? 'cartão' : 'cartão';
  const linha = ({ regra, proxima }: (typeof contas)[number]) => <li key={regra.id}><button class="evento" onClick={() => abrir(regra.tipo !== 'meta' ? { k: 'regra', id: regra.id } : regra.meta ? { k: 'meta', id: regra.meta } : { k: 'reserva' })}>
    <Icone n={regra.tipo} s={20} /><p>{regra.desc}<small>{quando(proxima.dia, e.hoje)}{regra.tipo === 'conta' ? `, ${como(proxima.via, proxima.cartao)}` : regra.tipo === 'meta' ? `, vai para ${regra.meta ? 'a meta' : 'a reserva'}` : ''}</small></p><b>{regra.tipo === 'salario' ? '+' : ''}{brl(proxima.centavos)}</b><span class="seta"><Icone n="depois" s={16} /></span></button></li>;
  return <div class="tela comp">
    <h1>{p.sai ? <>R$ {inteiro(p.sai)} saem da conta em 30 dias</> : 'Nada para pagar nos próximos 30 dias'}</h1>
    {p.sai > 0 && <Regua e={e} eventos={p.eventos} />}
    {vazio && <div class="cartao vazio"><h2>Cadastre o que sai todo mês</h2><p>Aluguel, luz, assinaturas e o cartão. Toque em Adicionar, e cada um aparece no saldo previsto no dia em que vence.</p></div>}
    {cartoes.map(k => <PainelCartao key={k.id} e={e} cartao={k} />)}
    {ps.length > 0 && <section class="solto"><h2>As parcelas acabam em {nomeDoMes(ultima)}{partes(ultima).a > partes(e.hoje).a + 1 || ultima >= somaMeses(inicioDoMes(e.hoje), 12) ? ` de ${partes(ultima).a}` : ''}</h2>
      <p class="leitura">Ainda faltam <b>R$ {brl(ps.reduce((s, x) => s + x.resta, 0))}</b></p><Raias ps={ps} abrir={id => abrir({ k: 'lancamento', id })} /></section>}
    {contas.length > 0 && <section class="solto"><h2>R$ {inteiro(porMes)} por mês em contas{contas.some(x => x.regra.tipo === 'meta') ? ' e metas' : ' fixas'}</h2><ul class="repete">{contas.map(linha)}</ul></section>}
    <section class="solto"><h2>{salarios.length ? `R$ ${inteiro(salarios.reduce((s, x) => s + x.proxima.centavos, 0))} de salário por mês` : 'Nenhum salário cadastrado'}</h2><ul class="repete">{salarios.map(linha)}</ul></section>
  </div>;
}
