import { useState } from 'preact/hooks';
import { encerrar, guardarPorMes, mudarPagamento, quandoChega, type Cadastro, type Quando } from '../regras/cadastro';
import { deIso, fimDoMes, inicioDoMes, MESES, noMes, paraIso, partes, porExtenso, type Dia } from '../regras/datas';
import { brl, lerValor } from '../regras/dinheiro';
import { contribuicao, corrigirGuardado, informarInvestimento, mover, renomearInvestimento, tirarMeta, valorDe } from '../regras/metas';
import { guardadoEm, investidoEm, nomesInvestidos } from '../regras/modelo';
import { mudaCadastro, novoId, useAcoes } from './acoes';
import { Campo, DataDe, DiaDoMes, lerQuando, Segmentos, Texto, textoDoValor, Valor } from './campos';
import { Folha } from './Folha';
import { Apagar, comLetraMaiuscula, VALOR_RUIM } from './Telas';

export const mesEAno = (d: Dia) => `${MESES[partes(d).m - 1]} de ${partes(d).a}`;
export const nomeInv = (n: string) => n || 'Investimentos';
/** Vazio vale zero. null é um texto que não é valor. */
const opcional = (t: string) => { const v = t.trim() ? lerValor(t) : 0; return v !== null && v >= 0 ? v : null; };

/** Cria, muda ou encerra o quanto vai por mês. O que já foi guardado fica. */
function comContribuicao(c: Cadastro, hoje: Dia, nome: string, valor: number, quando: Quando, meta?: string): Cadastro {
  const r = contribuicao(c, hoje, meta), m = inicioDoMes(hoje);
  if (!r) return valor ? { ...c, regras: [...c.regras, { id: novoId(), desc: nome, tipo: 'meta', quando, desde: hoje + 1, valores: [{ mes: m, centavos: valor }], ...(meta ? { meta } : {}) }] } : c;
  // Se a deste mês já passou, a mudança começa no próximo.
  const mes = noMes(partes(m).a, partes(m).m, r.quando.tipo === 'dia' ? r.quando.n : 31) <= hoje ? fimDoMes(hoje) + 1 : m;
  return { ...c, regras: c.regras.flatMap(x => x.id !== r.id ? [x] : !valor ? encerrar(x, hoje) : valorDe(x) === valor && x.quando.tipo === quando.tipo && x.quando.n === quando.n ? [{ ...x, desc: nome }] : mudarPagamento({ ...x, desc: nome }, mes, quando, valor, novoId())) };
}

export function Guardar({ para }: { para?: string }) {
  const { doc, hoje, estado, muda, voltar } = useAcoes(), c = doc.cadastro;
  const ops = [['', 'Reserva'], ...c.metas.map(m => [m.id, m.nome]), ...nomesInvestidos(c).map(n => [`inv:${n}`, nomeInv(n)])];
  const [t, setT] = useState(''), [modo, setModo] = useState<'mais' | 'menos'>('mais'), [onde, setOnde] = useState(para ?? ''), [dia, setDia] = useState(hoje), [erro, setErro] = useState(false);
  const v = lerValor(t), inv = onde.startsWith('inv:') ? onde.slice(4) : undefined, meta = inv === undefined && onde ? onde : undefined, tem = inv === undefined ? guardadoEm(estado, hoje, meta) : investidoEm(estado, hoje, inv), nome = ops.find(o => o[0] === onde)?.[1] ?? 'Reserva';
  const demais = modo === 'menos' && !!v && v > tem, salvar = async () => {
    if (!v || v < 0 || demais || dia > hoje) return setErro(true);
    if (await muda(mudaCadastro(k => mover(k, { id: novoId(), dia, centavos: modo === 'mais' ? v : -v, ...(meta ? { meta } : {}), ...(inv !== undefined ? { inv } : {}) })), modo === 'mais' ? `R$ ${brl(v)} guardados em ${nome}` : `R$ ${brl(v)} de volta na conta`)) voltar();
  };
  return <Folha titulo={modo === 'mais' ? 'Guardar dinheiro' : 'Trazer de volta para a conta'} fechar={voltar} acao={{ texto: modo === 'mais' ? 'Guardar' : 'Retirar', fazer: salvar }}>
    <Segmentos rotulo="Guardar ou retirar" opcoes={[['mais', 'Guardar'], ['menos', 'Retirar']] as const} valor={modo} mudar={setModo} />
    <Campo rotulo="Valor" erro={erro && !(v && v > 0) ? VALOR_RUIM : demais ? `${nome} tem só R$ ${brl(tem)}` : null} nota={modo === 'mais' ? 'Sai do saldo e continua sendo seu. Não conta como gasto.' : `${nome} tem R$ ${brl(tem)}.`}>{i => <Valor id={i} valor={t} mudar={setT} foco />}</Campo>
    <div class="linha-campo"><span class="rotulo">{modo === 'mais' ? 'Para onde vai' : 'De onde sai'}</span><div class="opcoes" role="group" aria-label="Onde">{ops.map(([k, n]) => <button type="button" key={k} class={k === onde ? 'on' : ''} aria-pressed={k === onde} onClick={() => setOnde(k)}>{n}</button>)}</div></div>
    <Campo rotulo="Quando" erro={dia > hoje ? 'Esta data ainda não chegou' : null} nota={dia < c.inicio ? 'Antes do começo do uso: não muda o saldo.' : undefined}>{i => <DataDe id={i} valor={dia} mudar={setDia} />}</Campo>
  </Folha>;
}

export function EditarReserva() {
  const { doc, hoje, estado, muda, voltar } = useAcoes(), c = doc.cadastro, r = contribuicao(c, hoje), tem = guardadoEm(estado, hoje);
  const [t, setT] = useState(tem ? textoDoValor(tem) : ''), [p, setP] = useState(r ? textoDoValor(valorDe(r)) : ''), [d, setD] = useState(r?.quando.tipo === 'dia' ? String(r.quando.n) : ''), [erro, setErro] = useState(false);
  const v = opcional(t), pm = opcional(p), q: Quando | null = r?.quando.tipo === 'util' && !d ? r.quando : lerQuando({ tipo: 'dia', n: d });
  const salvar = async () => {
    if (v === null || pm === null || (pm && !q)) return setErro(true);
    if (await muda(mudaCadastro(k => comContribuicao(corrigirGuardado(k, estado, v, novoId()), hoje, 'Reserva', pm, q ?? { tipo: 'dia', n: 5 })), 'Reserva salva')) voltar();
  };
  return <Folha titulo="Sua reserva" fechar={voltar} acao={{ texto: 'Salvar', fazer: salvar }}>
    <p class="intro">É o dinheiro para imprevistos. Pode estar em uma caixinha, poupança ou CDB.</p>
    <Campo rotulo="Quanto há hoje" erro={erro && v === null ? VALOR_RUIM : null} nota={tem && v !== null && v !== tem ? `${v > tem ? 'Aumenta' : 'Diminui'} R$ ${brl(Math.abs(v - tem))} sem mexer no saldo da conta. Serve para rendimentos.` : 'Não mexe no saldo da conta.'}>{i => <Valor id={i} valor={t} mudar={setT} />}</Campo>
    <PorMes p={p} setP={setP} d={d} setD={setD} erro={erro} pm={pm} q={q} />
  </Folha>;
}
const PorMes = ({ p, setP, d, setD, erro, pm, q, dica }: { p: string; setP: (t: string) => void; d: string; setD: (t: string) => void; erro: boolean; pm: number | null; q: Quando | null; dica?: preact.ComponentChildren }) => <>
  <Campo rotulo="Guardar todo mês, se quiser" erro={erro && pm === null ? VALOR_RUIM : null} nota={dica}>{i => <Valor id={i} valor={p} mudar={setP} />}</Campo>
  {!!pm && <Campo rotulo="No dia" erro={erro && !q ? 'Escreva um dia entre 1 e 31' : null} nota="Aparece em Compromissos e no saldo previsto.">{i => <DiaDoMes id={i} valor={d} mudar={setD} />}</Campo>}</>;

export function EditarMeta({ id }: { id?: string }) {
  const { doc, hoje, estado, muda, voltar, abrir } = useAcoes(), c = doc.cadastro, m = c.metas.find(x => x.id === id), r = m && contribuicao(c, hoje, m.id), tinha = m ? guardadoEm(estado, hoje, m.id) : 0;
  const [nome, setNome] = useState(m?.nome ?? ''), [t, setT] = useState(m ? textoDoValor(m.alvo) : ''), [ja, setJa] = useState(tinha ? textoDoValor(tinha) : ''), [prazo, setPrazo] = useState(m?.prazo ? paraIso(m.prazo).slice(0, 7) : ''), [p, setP] = useState(r ? textoDoValor(valorDe(r)) : ''), [d, setD] = useState(r?.quando.tipo === 'dia' ? String(r.quando.n) : ''), [erro, setErro] = useState(false);
  const alvo = lerValor(t), tem = opcional(ja), pm = opcional(p), q: Quando | null = r?.quando.tipo === 'util' && !d ? r.quando : lerQuando({ tipo: 'dia', n: d }), qq = q ?? { tipo: 'dia', n: 5 }, ini = prazo ? deIso(`${prazo}-01`) : null, fim = ini === null ? undefined : fimDoMes(ini);
  const falta = alvo && tem !== null ? Math.max(0, alvo - tem) : 0, precisa = falta && fim ? guardarPorMes(falta, qq, hoje, fim) : null, chega = falta && pm ? quandoChega(falta, pm, qq, hoje) : null, passou = fim !== undefined && fim < hoje && falta > 0;
  const salvar = async () => {
    const n = comLetraMaiuscula(nome.trim());
    if (!n || !alvo || alvo < 0 || tem === null || pm === null || (pm && !q)) return setErro(true);
    const mid = m?.id ?? novoId(), nova = { id: mid, nome: n, alvo, ...(fim !== undefined ? { prazo: fim } : {}) };
    if (await muda(mudaCadastro(k => {
      const x: Cadastro = { ...k, metas: m ? k.metas.map(y => y.id === mid ? nova : y) : [...k.metas, nova] };
      return comContribuicao(corrigirGuardado(x, estado, tem, novoId(), mid), hoje, n, tem >= alvo ? 0 : pm, qq, mid);
    }), `Meta salva: ${n}`)) voltar();
  };
  return <Folha titulo={m ? m.nome : 'Nova meta'} fechar={voltar} acao={{ texto: 'Salvar', fazer: salvar }}>
    {m && <button type="button" class="mais primeiro" onClick={() => abrir({ k: 'guardar', para: m.id }, true)}>Guardar ou retirar</button>}
    <Campo rotulo="Para quê" erro={erro && !nome.trim() ? 'Escreva um nome, por exemplo Viagem' : null}>{i => <Texto id={i} valor={nome} mudar={setNome} max={24} dica="Viagem" />}</Campo>
    <Campo rotulo="Quanto custa" erro={erro && !(alvo && alvo > 0) ? VALOR_RUIM : null}>{i => <Valor id={i} valor={t} mudar={setT} />}</Campo>
    <Campo rotulo="Quanto já tem" erro={erro && tem === null ? VALOR_RUIM : null} nota="Não mexe no saldo da conta.">{i => <Valor id={i} valor={ja} mudar={setJa} />}</Campo>
    <Campo rotulo="Até quando, se houver prazo" erro={passou ? 'Este mês já passou' : null}>{i => <div class="entrada"><input id={i} type="month" value={prazo} min={paraIso(hoje).slice(0, 7)} onInput={e => setPrazo(e.currentTarget.value)} />{prazo && <button type="button" onClick={() => setPrazo('')}>Tirar</button>}</div>}</Campo>
    <PorMes p={p} setP={setP} d={d} setD={setD} erro={erro} pm={pm} q={q} dica={chega ? `Completa em ${mesEAno(chega)}.${precisa && fim && chega > fim ? ` Para o prazo, seriam R$ ${brl(precisa)} por mês.` : ''}` : precisa ? `Para chegar no prazo: R$ ${brl(precisa)} por mês.` : undefined} />
    {!!precisa && pm !== precisa && <button type="button" class="mais" onClick={() => { setP(textoDoValor(precisa)); if (!d) setD(String(qq.n)); }}>Usar R$ {brl(precisa)} por mês</button>}
    {m && <><Apagar texto="Tirar esta meta" certeza="Tocar de novo para tirar" fazer={async () => { if (await muda(mudaCadastro(k => tirarMeta(k, m.id, hoje)), `${m.nome} saiu das metas`)) voltar(); }} />{tinha > 0 && <p class="nota-campo centro">Os R$ {brl(tinha)} passam para a reserva.</p>}</>}
  </Folha>;
}

export function EditarInvestimento({ nome: era }: { nome?: string }) {
  const { doc, hoje, estado, muda, voltar, abrir } = useAcoes(), novo = era === undefined, vale = novo ? 0 : investidoEm(estado, hoje, era), usados = nomesInvestidos(doc.cadastro);
  const [nome, setNome] = useState(era ?? ''), [t, setT] = useState(novo ? '' : textoDoValor(vale)), [erro, setErro] = useState(false), v = lerValor(t), n = comLetraMaiuscula(nome.trim()), repetido = n !== era && usados.some(u => u.toLowerCase() === n.toLowerCase());
  const ultimo = novo ? null : doc.cadastro.investimentos.filter(x => (x.nome ?? '') === era).reduce<Dia | null>((m, x) => m === null || x.dia > m ? x.dia : m, null);
  const salvar = async () => {
    if (!n || repetido || v === null || v < 0 || (novo && !v)) return setErro(true);
    if (await muda(mudaCadastro(k => informarInvestimento(novo || n === era ? k : renomearInvestimento(k, era, n), n, v, hoje)), `${n}: R$ ${brl(v)}`)) voltar();
  };
  return <Folha titulo={novo ? 'Novo investimento' : nomeInv(era)} fechar={voltar} acao={{ texto: 'Salvar valor', fazer: salvar }}>
    {!novo && <button type="button" class="mais primeiro" onClick={() => abrir({ k: 'guardar', para: `inv:${era}` }, true)}>Investir mais ou resgatar</button>}
    <Campo rotulo="Quanto vale hoje" erro={erro && (v === null || v < 0 || (novo && !v)) ? VALOR_RUIM : null} nota={ultimo ? `Informado em ${porExtenso(ultimo)}. Não mexe no saldo da conta.` : 'Você atualiza quando quiser. O app não busca cotações.'}>{i => <Valor id={i} valor={t} mudar={setT} foco={!novo} />}</Campo>
    <Campo rotulo="Nome" erro={erro && !n ? 'Escreva um nome, por exemplo Tesouro' : erro && repetido ? 'Já existe um investimento com este nome' : null}>{i => <Texto id={i} valor={nome} mudar={setNome} max={24} dica="Tesouro" />}</Campo>
    {!novo && <Apagar texto="Apagar investimento e histórico" certeza="Tocar de novo para apagar" fazer={async () => { if (await muda(mudaCadastro(k => ({ investimentos: k.investimentos.filter(x => (x.nome ?? '') !== era),
      // O que saiu da conta para ele continua fora da conta, como um movimento sem destino.
      guardados: k.guardados.filter(g => g.inv !== era), ajustes: [...k.ajustes, ...k.guardados.filter(g => g.inv === era && !g.fora).map(g => ({ id: g.id, dia: g.dia, centavos: -g.centavos, desc: `Investimento: ${nomeInv(era!)}` }))] })), `${nomeInv(era)} apagado`)) voltar(); }} />}
  </Folha>;
}
