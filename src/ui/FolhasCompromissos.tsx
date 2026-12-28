import { useState } from 'preact/hooks';
import { calcular, diaDaRegra, encerrar, mudarPagamento, mudarSoNoMes, proxima } from '../regras/cadastro';
import { acertarFatura, cartoesAtivos, contasNoCartao, emAndamento, faturaFechada, faturas, novoCartao, pulados, tirarCartao, voltarNoMes } from '../regras/compromissos';
import { diaDaSemana, inicioDoMes, MESES, nomeDoMes, partes, porExtenso } from '../regras/datas';
import { brl, inteiro, lerValor } from '../regras/dinheiro';
import { vencimentoDaCompra, type Cartao } from '../regras/fatura';
import type { Lido } from '../regras/interpretar';
import { saldoEm, type Categoria } from '../regras/modelo';
import { mudaCadastro, novoId, useAcoes, type Tela } from './acoes';
import { Campo, Categorias, DiaDoMes, lerQuando, Pagamento, Segmentos, Texto, textoDoValor, Valor, type DiaDigitado } from './campos';
import { Limite, textoDaFatura } from './Compromissos';
import { Folha, Linhas } from './Folha';
import { Apagar, comLetraMaiuscula, DIA_RUIM, VALOR_RUIM } from './Telas';

const nomeDe = (k: Cartao) => k.nome.trim() || 'Cartão';
const inteiroEntre = (t: string, de: number, ate: number) => /^\d{1,2}$/.test(t) && +t >= de && +t <= ate ? +t : null;

/** Débito ou qual cartão. Sem cartão cadastrado, escolher cartão abre o cadastro dele por cima. */
export function Forma({ valor, mudar }: { valor: string; mudar: (v: string) => void }) {
  const { doc, abrir } = useAcoes(), ks = doc.cadastro.cartoes.filter(k => !k.encerrado || k.id === valor);
  if (!ks.length) return <Segmentos rotulo="Forma de pagamento" opcoes={[['conta', 'Débito'], ['novo', 'Cartão']] as const} valor="conta" mudar={v => v === 'novo' && abrir({ k: 'cartao' })} />;
  const ops = [['conta', 'Débito'] as const, ...ks.map(k => [k.id, nomeDe(k)] as const)];
  return ops.length <= 3 ? <Segmentos rotulo="Forma de pagamento" opcoes={ops} valor={valor} mudar={mudar} />
    : <div class="opcoes" role="group" aria-label="Forma de pagamento">{ops.map(([v, t]) => <button type="button" key={v} aria-pressed={v === valor} class={v === valor ? 'on' : ''} onClick={() => mudar(v)}>{t}</button>)}</div>;
}

export function Adicionar() {
  const { doc, voltar, abrir } = useAcoes(), tem = cartoesAtivos(doc.cadastro).length > 0, vai = (t: Tela) => () => abrir(t, true);
  return <Folha titulo="O que você quer adicionar" fechar={voltar} rotulo="Cancelar">
    <Linhas itens={[
      { nome: 'Conta ou assinatura', nota: 'Aluguel, luz, internet, streaming', tocar: vai({ k: 'regra', tipo: 'conta' }) },
      { nome: 'Cartão de crédito', nota: 'Fechamento, vencimento e limite', tocar: vai({ k: 'cartao' }) },
      { nome: 'Parcelas que já começaram', nota: 'Uma compra antiga que você ainda paga', tocar: vai(tem ? { k: 'andamento' } : { k: 'cartao', segue: { k: 'andamento' } }) },
      { nome: 'Salário ou adiantamento', nota: 'Outro pagamento que cai todo mês', tocar: vai({ k: 'regra', tipo: 'salario' }) },
      { nome: 'Meta', nota: 'Quanto custa e quanto guardar por mês', tocar: vai({ k: 'meta' }) },
    ]} />
    <p class="nota">Uma compra nova parcelada você escreve na tela Agora, por exemplo tênis 600 cartão 6x.</p>
  </Folha>;
}

/** Serve para salário, conta fixa e assinatura: só mudam os nomes e a forma de pagar. */
export function EditarRegra({ id, mes, tipo = 'conta' }: { id?: string; mes?: number; tipo?: 'salario' | 'conta' }) {
  const { doc, hoje, muda, voltar } = useAcoes(), c = doc.cadastro, r = c.regras.find(x => x.id === id), prox = r && proxima(r, hoje), t = r?.tipo ?? tipo, sal = t === 'salario';
  // A chave do mês vem no fim do id da ocorrência.
  const m = mes ?? (prox ? +prox.id.split(':').pop()! : inicioDoMes(hoje)), nesteMes = r?.so?.[m];
  const atual = r ? nesteMes?.centavos ?? r.valores.reduce((v, x) => x.mes <= m ? x.centavos : v, r.valores[0].centavos) : 0;
  const [valor, setValor] = useState(r ? textoDoValor(atual) : ''), [q, setQ] = useState<DiaDigitado>(r ? { tipo: r.quando.tipo, n: String(r.quando.n) } : { tipo: 'dia', n: '' });
  const [desc, setDesc] = useState(r?.desc ?? (sal ? c.regras.some(x => x.tipo === 'salario') ? 'Adiantamento' : 'Salário' : '')), [so, setSo] = useState<'so' | 'todos'>('todos'), [erro, setErro] = useState(false);
  const [por, setPor] = useState(r?.via === 'cartao' ? r.cartao ?? c.cartoes[0]?.id ?? 'conta' : 'conta'), [ja, setJa] = useState<'sim' | 'nao'>('sim');
  const v = lerValor(valor), quando = lerQuando(q), nomeMes = nomeDoMes(m), eHoje = !r && !!quando && diaDaRegra(quando, m) === hoje && por === 'conta', desde = eHoje && ja === 'nao' ? hoje : hoje + 1;
  const dia = quando && (r ? diaDaRegra(quando, m) : [m, inicioDoMes(m + 40)].map(x => diaDaRegra(quando, x)).find(d => d >= desde));
  const via = por === 'conta' ? { via: 'conta' as const, cartao: undefined } : { via: 'cartao' as const, cartao: por };
  const salvar = async () => {
    const nome = comLetraMaiuscula(desc.trim()) || (sal ? 'Salário' : '');
    if (!v || v < 0 || !quando || !nome) return setErro(true);
    const ok = await muda(mudaCadastro(k => ({ regras: r
      ? k.regras.flatMap(x => x.id !== r.id ? [x] : so === 'so' ? [mudarSoNoMes(x, m, { centavos: v, dia: diaDaRegra(quando, m) })] : mudarPagamento({ ...x, desc: nome }, m, quando, v, novoId(), via))
      : [...k.regras, { id: novoId(), desc: nome, tipo: t, quando, desde, valores: [{ mes: inicioDoMes(hoje), centavos: v }], ...via }] })), `${nome}: R$ ${brl(v)}${r ? so === 'so' ? ` em ${nomeMes}` : ` de ${nomeMes} em diante` : ' todo mês'}`);
    if (ok) voltar();
  };
  const troca = (f: (x: NonNullable<typeof r>) => NonNullable<typeof r>[], recado: string) => async () => { if (await muda(mudaCadastro(k => ({ regras: k.regras.flatMap(x => x.id === r!.id ? f(x) : [x]) })), recado)) voltar(); };
  const passou = !!r && m <= hoje && diaDaRegra(r.quando, m) <= hoje;
  return <Folha titulo={r ? r.desc : sal ? 'Novo pagamento' : 'Conta ou assinatura'} fechar={voltar} acao={{ texto: 'Salvar', fazer: salvar }}>
    {!r && !sal && <Campo rotulo="Nome" erro={erro && !desc.trim() ? 'Escreva um nome, por exemplo Aluguel' : null}>{i => <Texto id={i} valor={desc} mudar={setDesc} max={30} dica="Aluguel" />}</Campo>}
    <Campo rotulo={sal ? 'Valor que cai na conta' : 'Valor'} erro={erro && !(v && v > 0) ? VALOR_RUIM : null} nota={!r && !sal ? 'Se muda todo mês, escreva o valor de sempre. Depois você corrige só naquele mês.' : undefined}>{i => <Valor id={i} valor={valor} mudar={setValor} />}</Campo>
    <Campo rotulo={sal ? 'Dia do pagamento' : 'Vence em'} erro={erro && !quando ? DIA_RUIM : null} nota={dia ? `${r ? `Em ${nomeMes}, é` : 'O próximo é'} dia ${partes(dia).d}, ${diaDaSemana(dia)}.` : undefined}>{i => <Pagamento id={i} valor={q} mudar={setQ} />}</Campo>
    {eHoje && <div class="linha-campo"><span class="rotulo">{sal ? 'O de hoje já está no saldo?' : 'A de hoje já foi paga?'}</span><Segmentos rotulo="Já aconteceu?" opcoes={[['sim', sal ? 'Já está' : 'Já paguei'], ['nao', 'Ainda não']] as const} valor={ja} mudar={setJa} /></div>}
    {t === 'conta' && so === 'todos' && <div class="linha-campo"><span class="rotulo">Como é paga</span><Forma valor={por} mudar={setPor} /></div>}
    {r && <div class="linha-campo"><span class="rotulo">A mudança vale</span><Segmentos rotulo="A mudança vale" opcoes={[['so', `Só em ${nomeMes}`], ['todos', 'Daí em diante']] as const} valor={so} mudar={setSo} /></div>}
    {(r || sal) && so === 'todos' && <Campo rotulo="Nome">{i => <Texto id={i} valor={desc} mudar={setDesc} max={30} />}</Campo>}
    {r && <div class="saidas">{pulados(r, hoje).map(x => <button type="button" class="mais" key={x} onClick={troca(k => [voltarNoMes(k, x)], `${r.desc} volta em ${nomeDoMes(x)}`)}>Voltar a ter em {nomeDoMes(x)}</button>)}
      {!passou && <button type="button" class="mais" onClick={troca(k => [mudarSoNoMes(k, m, null)], `Sem ${r.desc} em ${nomeMes}`)}>Não vai ter em {nomeMes}</button>}
      <Apagar texto={sal ? 'Não recebo mais' : 'Não pago mais'} certeza="Tocar de novo para encerrar" fazer={troca(k => encerrar(k, hoje), `${r.desc} não se repete mais`)} /></div>}
  </Folha>;
}

export function EditarCartao({ id, depois, segue, salvarLido }: { id?: string; depois?: Lido; segue?: Tela; salvarLido: (l: Lido) => void }) {
  const { doc, hoje, estado, muda, voltar, abrir } = useAcoes(), cad = doc.cadastro, c = cad.cartoes.find(k => k.id === id);
  const [nome, setNome] = useState(c?.nome ?? (cad.cartoes.length ? '' : 'Cartão')), [fecha, setFecha] = useState(c ? String(c.fecha) : ''), [vence, setVence] = useState(c ? String(c.vence) : ''), [limite, setLimite] = useState(c?.limite ? textoDoValor(c.limite) : '');
  const [aberta, setAberta] = useState(''), [fechada, setFechada] = useState(''), [erro, setErro] = useState(false), [preso, setPreso] = useState<string | null>(null);
  const f = lerQuando({ tipo: 'dia', n: fecha })?.n, v = lerQuando({ tipo: 'dia', n: vence })?.n, valor = (t: string) => t.trim() ? lerValor(t) : 0, lim = valor(limite), va = valor(aberta), vf = valor(fechada), ruim = (x: number | null) => erro && (x === null || x < 0) ? VALOR_RUIM : null;
  const repetido = cad.cartoes.some(k => k.id !== id && !k.encerrado && k.nome.trim().toLowerCase() === nome.trim().toLowerCase()), semNome = !depois && (!nome.trim() || repetido);
  const novo: Cartao | null = f && v ? { ...c, id: c?.id ?? 'novo', nome: nome.trim() || 'Cartão', limite: lim ?? 0, fecha: f, vence: v } : null, pendente = !c && novo ? faturaFechada(hoje, novo) : null;
  // Mudar as datas refaz as faturas antigas. Se isso mexer no saldo de hoje, a pessoa fica sabendo antes.
  const dif = c && novo ? saldoEm(calcular({ ...cad, cartoes: cad.cartoes.map(k => k.id === c.id ? novo : k) }, hoje), hoje) - saldoEm(estado, hoje) : 0;
  const salvar = async () => {
    if (!novo || semNome || lim === null || lim < 0 || va === null || va < 0 || vf === null || vf < 0) return setErro(true);
    const nid = c?.id ?? novoId();
    const ok = await muda(mudaCadastro(k => {
      if (c) return { cartoes: k.cartoes.map(x => x.id === c.id ? { ...x, nome: novo.nome, limite: novo.limite, fecha: novo.fecha, vence: novo.vence } : x) };
      let x = novoCartao(k, { ...novo, id: nid });
      if (va) x = acertarFatura(x, nid, vencimentoDaCompra(hoje, novo), va, hoje, novoId());
      if (vf && pendente) x = acertarFatura(x, nid, pendente, vf, hoje, novoId());
      return x;
    }), depois || segue ? undefined : 'Cartão salvo');
    if (!ok) return;
    if (segue) return abrir(segue, true);
    voltar(); if (depois) salvarLido({ ...depois, cartao: nid });
  };
  const tirar = async () => {
    const contas = contasNoCartao(cad, c!.id, hoje);
    if (contas.length) return setPreso(`Antes, mude a forma de pagar de ${contas.map(x => x.desc).join(', ')}.`);
    if (await muda(k => ({ ...k, cadastro: tirarCartao(k.cadastro, c!.id) }), `${nomeDe(c!)} não aparece mais`)) { voltar(); voltar(); }
  };
  return <Folha titulo={c ? 'Dados do cartão' : depois ? 'Quando vence sua fatura' : 'Seu cartão'} fechar={voltar} acao={{ texto: depois ? 'Salvar gasto' : segue ? 'Continuar' : 'Salvar', fazer: salvar }}>
    {!c && <p class="intro">Com os dois dias, cada compra cai na fatura certa. Eles estão na fatura e no app do cartão.</p>}
    {!depois && <Campo rotulo="Nome do cartão" erro={erro && semNome ? repetido ? 'Já existe um cartão com este nome' : 'Escreva um nome para diferenciar do outro' : null} nota={cad.cartoes.length > (c ? 1 : 0) ? 'Escreva o nome no lançamento para usar este cartão: tênis 600 ' + (nome.trim().toLowerCase() || 'nome') : undefined}>{i => <Texto id={i} valor={nome} mudar={setNome} max={20} />}</Campo>}
    <div class="dois-campos"><Campo rotulo="Fecha no dia" erro={erro && !f ? 'De 1 a 31' : null}>{i => <DiaDoMes id={i} valor={fecha} mudar={setFecha} />}</Campo><Campo rotulo="Vence no dia" erro={erro && !v ? 'De 1 a 31' : null}>{i => <DiaDoMes id={i} valor={vence} mudar={setVence} />}</Campo></div>
    {dif !== 0 && <p class="nota-campo">Isso refaz as faturas antigas e {dif > 0 ? 'aumenta' : 'diminui'} o saldo de hoje em R$ {brl(Math.abs(dif))}. Se não bater com o banco, use Corrigir na tela Agora.</p>}
    {!depois && <Campo rotulo="Limite, se quiser acompanhar" erro={ruim(lim)}>{i => <Valor id={i} valor={limite} mudar={setLimite} />}</Campo>}
    {!c && !depois && novo && <><Campo rotulo="Quanto já tem na fatura aberta" erro={ruim(va)} nota={`É a que vence em ${porExtenso(vencimentoDaCompra(hoje, novo))}. ${segue ? 'Conte também a parcela que você vai cadastrar.' : 'Pode deixar em branco e acertar depois.'}`}>{i => <Valor id={i} valor={aberta} mudar={setAberta} />}</Campo>
      {pendente && <Campo rotulo="Fatura que já fechou e falta pagar" erro={ruim(vf)} nota={`Vence em ${porExtenso(pendente)}. Se já pagou, deixe em branco.`}>{i => <Valor id={i} valor={fechada} mudar={setFechada} />}</Campo>}</>}
    {c && <Apagar texto="Não uso mais este cartão" certeza="Tocar de novo para retirar" fazer={tirar} />}{preso && <p class="erro" role="alert">{preso}</p>}
  </Folha>;
}

export function VerFaturas({ id }: { id: string }) {
  const { doc, hoje, estado, voltar, abrir } = useAcoes(), k = doc.cadastro.cartoes.find(x => x.id === id), [i, setI] = useState(0);
  if (!k) return null;
  const fs = faturas(doc.cadastro, hoje, k), f = fs[Math.min(i, fs.length - 1)], max = Math.max(1, ...fs.map(x => x.total)), falta = f.total - f.ateHoje;
  return <Folha titulo={k.nome === 'Cartão' ? 'Faturas do cartão' : nomeDe(k)} fechar={voltar}>
    <p class="grande"><small>R$</small>{f.total < 0 ? '−' : ''}{inteiro(Math.abs(f.total))}<small>,{brl(f.total).slice(-2)}</small></p>
    <p class="fatura-n">{comLetraMaiuscula(textoDaFatura(f, hoje))}</p>
    {fs.length > 1 && <div class="colunas" role="group" aria-label="Faturas">{fs.map((x, j) => <button type="button" key={x.vence} aria-pressed={x === f} aria-label={`Fatura de ${nomeDoMes(x.vence)}, R$ ${brl(x.total)}`} class={x === f ? 'on' : ''} onClick={() => setI(j)}><b>{inteiro(x.total)}</b><i style={{ height: `${Math.max(3, x.total / max * 96)}px` }} /><span>{MESES[partes(x.vence).m - 1].slice(0, 3)}</span></button>)}</div>}
    <Limite e={estado} cartao={k} fs={fs} />
    {f.itens.length ? <Linhas itens={f.itens.map(l => ({ nome: l.desc, nota: l.parcela ? `parcela ${l.parcela[0]} de ${l.parcela[1]}` : l.dia > hoje ? `vai cair em ${porExtenso(l.dia)}` : porExtenso(l.dia), valor: brl(l.centavos),
      tocar: l.tipo === 'gasto' ? () => abrir({ k: 'lancamento', id: l.origem! }) : l.origem ? () => abrir({ k: 'regra', id: l.origem!, mes: +l.id.split(':').pop()! }) : undefined }))} /> : <p class="nota">Nenhuma compra nesta fatura.</p>}
    {f.estado !== 'futura' && <button type="button" class="mais" onClick={() => abrir({ k: 'acerto', id, vence: f.vence })}>O valor no banco é outro</button>}
    <button type="button" class="mais" onClick={() => abrir({ k: 'cartao', id })}>Mudar datas, limite ou nome</button>
    <p class="nota">{falta > 0 ? `R$ ${brl(falta)} ainda não foram cobrados. ` : ''}No vencimento, a fatura sai do saldo como pagamento, sem contar como gasto de novo.</p>
  </Folha>;
}

export function Acerto({ id, vence }: { id: string; vence: number }) {
  const { doc, hoje, muda, voltar } = useAcoes(), k = doc.cadastro.cartoes.find(x => x.id === id)!, f = faturas(doc.cadastro, hoje, k).find(x => x.vence === vence);
  const [t, setT] = useState(textoDoValor(f?.ateHoje ?? 0)), [erro, setErro] = useState(false), v = lerValor(t), dif = v === null ? 0 : v - (f?.ateHoje ?? 0), depois = (f?.total ?? 0) - (f?.ateHoje ?? 0);
  const salvar = async () => {
    if (v === null || v < 0) return setErro(true);
    if (!dif || await muda(d => ({ ...d, cadastro: acertarFatura(d.cadastro, id, vence, v, hoje, novoId()) }), 'Fatura acertada')) voltar();
  };
  return <Folha titulo="Quanto o banco mostra nesta fatura" fechar={voltar} acao={{ texto: 'Salvar valor', fazer: salvar }}>
    <Campo rotulo={`Fatura que vence em ${porExtenso(vence)}`} erro={erro && (v === null || v < 0) ? VALOR_RUIM : null} nota={dif ? `${dif > 0 ? 'Entram' : 'Saem'} R$ ${brl(Math.abs(dif))} como acerto. Não conta como gasto no Painel.` : 'Igual ao que o app calculou.'}>{i => <Valor id={i} valor={t} mudar={setT} foco />}</Campo>
    {depois > 0 && <p class="nota">Não inclua R$ {brl(depois)} que ainda vão ser cobrados até o fechamento. O app soma sozinho.</p>}
  </Folha>;
}

export function EmAndamento() {
  const { doc, hoje, muda, voltar } = useAcoes(), ks = cartoesAtivos(doc.cadastro);
  const [desc, setDesc] = useState(''), [valor, setValor] = useState(''), [p, setP] = useState(''), [n, setN] = useState(''), [cat, setCat] = useState<Categoria>('Compras'), [por, setPor] = useState(ks[0]?.id), [erro, setErro] = useState(false);
  const k = ks.find(x => x.id === por) ?? ks[0], v = lerValor(valor), vezes = inteiroEntre(n, 2, 99), parcela = inteiroEntre(p, 1, vezes ?? 99);
  if (!k) return null;
  const fatura = faturas(doc.cadastro, hoje, k).find(f => f.estado === 'aberta')!, acerto = (k.acertos ?? []).some(a => vencimentoDaCompra(a.dia, k) === fatura.vence);
  // Se a fatura já foi acertada com o banco, esta parcela já está naquele total e não pode ser somada de novo.
  const [ja, setJa] = useState<'sim' | 'nao'>('sim');
  const salvar = async () => {
    const nome = comLetraMaiuscula(desc.trim());
    if (!nome || !v || v < 0 || !vezes || !parcela) return setErro(true);
    const ok = await muda(d => {
      const c = { ...d.cadastro, compras: [...d.cadastro.compras, emAndamento({ id: novoId(), desc: nome, cat, centavos: v, parcela, vezes }, k, hoje)] };
      return { ...d, cadastro: acerto && ja === 'sim' ? acertarFatura(c, k.id, fatura.vence, fatura.ateHoje, hoje, novoId()) : c };
    }, `${nome}: ${vezes - parcela + 1 === 1 ? 'falta 1 parcela' : `faltam ${vezes - parcela + 1} parcelas`} de R$ ${brl(v)}`);
    if (ok) voltar();
  };
  return <Folha titulo="Parcelas que já começaram" fechar={voltar} acao={{ texto: 'Salvar parcelas', fazer: salvar }}>
    <Campo rotulo="O que foi comprado" erro={erro && !desc.trim() ? 'Escreva um nome, por exemplo Geladeira' : null}>{i => <Texto id={i} valor={desc} mudar={setDesc} max={40} dica="Geladeira" />}</Campo>
    <Campo rotulo="Valor de cada parcela" erro={erro && !(v && v > 0) ? VALOR_RUIM : null}>{i => <Valor id={i} valor={valor} mudar={setValor} />}</Campo>
    <div class="dois-campos"><Campo rotulo="Parcela de agora" erro={erro && !parcela ? 'Confira o número' : null}>{i => <DiaDoMes id={i} valor={p} mudar={setP} />}</Campo><Campo rotulo="Total de parcelas" erro={erro && !vezes ? 'De 2 a 99' : null}>{i => <DiaDoMes id={i} valor={n} mudar={setN} />}</Campo></div>
    <p class="nota-campo">A parcela de agora é a da fatura que vence em {porExtenso(fatura.vence)}.</p>
    {ks.length > 1 && <div class="linha-campo"><span class="rotulo">Cartão</span><div class="opcoes">{ks.map(x => <button type="button" key={x.id} class={x === k ? 'on' : ''} aria-pressed={x === k} onClick={() => setPor(x.id)}>{nomeDe(x)}</button>)}</div></div>}
    {acerto && <div class="linha-campo"><span class="rotulo">Essa parcela já está nos R$ {brl(fatura.ateHoje)} da fatura?</span><Segmentos rotulo="Já está na fatura?" opcoes={[['sim', 'Já está'], ['nao', 'Ainda não']] as const} valor={ja} mudar={setJa} /></div>}
    <div class="linha-campo"><span class="rotulo">Categoria</span><Categorias valor={cat} mudar={setCat} /></div>
  </Folha>;
}
