import { useMemo, useRef, useState } from 'preact/hooks';
import { aplicar, faturaDoArquivo, opcoesDeRegra, propor, type Destino, type Item } from '../importar/conferir';
import { chaveDasColunas, decodificar, FaltamColunas, LeituraInsegura, lerCsv, lerOfx, lerPdf, NaoReconhecido, tabela, ultimaCompra, type Arquivo, type Colunas } from '../importar/leitura';
import { cartoesAtivos } from '../regras/compromissos';
import { partes, porExtenso, somaMeses, type Dia } from '../regras/datas';
import { brl } from '../regras/dinheiro';
import { vencimentoDaCompra } from '../regras/fatura';
import { novoId, useAcoes } from './acoes';
import { Campo, Categorias, Segmentos, Texto } from './campos';
import { Folha } from './Folha';
import { Icone } from './icones';

interface Lendo { nome: string; dados: Uint8Array }
const minuscula = (t: string) => t.replace(/^./, l => l.toLowerCase());

export function Importar() {
  const { doc, hoje, muda, voltar, abrir } = useAcoes(), arq = useRef<HTMLInputElement>(null);
  const [bruto, setBruto] = useState<Lendo | null>(null), [a, setA] = useState<Arquivo | null>(null), [erro, setErro] = useState<string | null>(null), [lendo, setLendo] = useState(false);
  const [senha, setSenha] = useState<string | null>(null), [nomes, setNomes] = useState<string[] | null>(null), [uso, setUso] = useState<Colunas>({ dia: -1, valor: -1, desc: -1, tipo: 'conta' }), [corrigido, setCorrigido] = useState<Colunas | null>(null);

  const ler = async (x: Lendo, op: { senha?: string; uso?: Colunas } = {}) => {
    setErro(null); setLendo(true);
    try {
      const pdf = String.fromCharCode(...x.dados.slice(0, 5)) === '%PDF-';
      let r: Arquivo;
      if (pdf) { const { linhasDoPdf, PedeSenha } = await import('../importar/pdf'); try { r = lerPdf(await linhasDoPdf(x.dados.slice(), op.senha)); } catch (e) { if (!(e instanceof PedeSenha)) throw e; setSenha(op.senha ?? ''); if (op.senha) setErro('A senha não abre este PDF. No Nubank e em outros bancos, costuma ser parte do CPF'); setLendo(false); return; } }
      else { const t = decodificar(x.dados); r = /<OFX>/i.test(t) ? lerOfx(t, x.nome) : lerCsv(t, x.nome, doc.colunas, op.uso); }
      if (!r.linhas.length) setErro('Este arquivo não tem nenhum lançamento. Escolha um período com movimento.'); else { setA(r); setNomes(null); setSenha(null); if (op.uso) setCorrigido(op.uso); }
    } catch (e) {
      const ehPdf = String.fromCharCode(...x.dados.slice(0, 5)) === '%PDF-';
      if (e instanceof FaltamColunas) { setNomes(e.nomes); if (op.uso) setErro('Com estas colunas não encontrei datas e valores. Confira o exemplo de cada uma.'); }
      else { setBruto(null); setErro(e instanceof LeituraInsegura ? 'Li o PDF, mas a soma das linhas não bate com o total dele. Para não arriscar valores errados, não importei nada. Peça o mesmo período em OFX ou CSV.'
        : ehPdf ? 'Não consegui ler este PDF com segurança, e nada foi importado. Peça o mesmo período em OFX ou CSV.' : e instanceof NaoReconhecido ? 'Este arquivo não parece um extrato. Escolha um que termine em .ofx, .csv ou .pdf.' : 'Não consegui ler o arquivo. Se ele está no iCloud, abra-o uma vez no app Arquivos e tente de novo.'); }
    }
    setLendo(false);
  };
  const escolher = async (f?: File) => {
    if (!f) return; setA(null); setNomes(null); setSenha(null); setCorrigido(null);
    if (f.size > 20e6) return setErro('Este arquivo é grande demais para um extrato. Escolha um período menor.');
    let x: Lendo; try { x = { nome: f.name, dados: new Uint8Array(await f.arrayBuffer()) }; } catch { return setErro('Não consegui abrir o arquivo. Se ele está no iCloud, abra-o uma vez no app Arquivos e tente de novo.'); }
    setBruto(x); await ler(x);
  };
  const entrada = <input ref={arq} type="file" class="so-leitor" tabIndex={-1} aria-label="Extrato ou fatura" onChange={e => { const el = e.currentTarget; escolher(el.files?.[0]); el.value = ''; }} />, outro = () => arq.current?.click();

  if (nomes && bruto) {
    const t = tabela(decodificar(bruto.dados)), i = t.findIndex(l => l.join() === nomes.join()), ex = t[i + 1] ?? [];
    const coluna = (k: 'dia' | 'valor' | 'desc', r: string) => <div class="linha-campo"><span class="rotulo">{r}</span><div class="opcoes" role="group" aria-label={r}>{nomes.map((n, j) => <button type="button" key={j} class={uso[k] === j ? 'on' : ''} aria-pressed={uso[k] === j} onClick={() => setUso({ ...uso, [k]: j })}>{n || `Coluna ${j + 1}`}</button>)}</div>{uso[k] >= 0 && <p class="nota-campo">Na primeira linha: {ex[uso[k]] || 'vazio'}</p>}</div>;
    const falta = uso.dia < 0 || uso.valor < 0 || uso.desc < 0;
    return <Folha titulo="O que é cada coluna" fechar={voltar} acao={{ texto: lendo ? 'Lendo' : 'Continuar', fazer: () => falta ? setErro('Escolha a data, o valor e a descrição') : ler(bruto, { uso }), ocupado: lendo }}>
      <p class="intro">Vou lembrar da resposta para os próximos arquivos deste banco.</p>{erro && <p class="erro" role="alert">{erro}</p>}
      {coluna('dia', 'Data')}{coluna('valor', 'Valor')}{coluna('desc', 'Descrição')}
      <div class="linha-campo"><span class="rotulo">O arquivo é</span><Segmentos rotulo="O arquivo é" opcoes={[['conta', 'Extrato da conta'], ['cartao', 'Fatura do cartão']] as const} valor={uso.tipo} mudar={tipo => setUso({ ...uso, tipo })} /></div>
    </Folha>;
  }
  if (senha !== null && bruto) return <Folha titulo="Este PDF tem senha" fechar={voltar} acao={{ texto: lendo ? 'Abrindo' : 'Abrir PDF', fazer: () => ler(bruto, { senha }), ocupado: lendo || !senha }}>
    <Campo rotulo="Senha do PDF" erro={erro} nota="É a que o banco usa no arquivo. Ela não é guardada.">{i => <Texto id={i} valor={senha} mudar={setSenha} />}</Campo></Folha>;
  if (a) return <>{entrada}<Revisao key={bruto?.nome} a={a} outro={outro} colunas={a.colunas ? () => { setUso(a.colunas!.uso); setNomes(a.colunas!.nomes); setErro(null); } : undefined}
    salvar={async (itens, op, n) => { const dados = () => muda(d => { const r = aplicar(d, a, itens, hoje, novoId, op).doc; return corrigido && a.colunas ? { ...r, colunas: { ...r.colunas, [chaveDasColunas(a.colunas.nomes)]: corrigido } } : r; }, n === 1 ? '1 linha importada' : `${n} linhas importadas`); if (await dados()) voltar(); }} abrirCartao={() => abrir({ k: 'cartao' })} /></>;
  return <Folha titulo="Importar do banco" fechar={voltar} acao={{ texto: lendo ? 'Lendo' : 'Escolher arquivo', fazer: outro, ocupado: lendo }}>
    {entrada}{erro && <p class="erro primeiro" role="alert">{erro}</p>}
    <ol class="passos"><li>No app do Nubank, peça o extrato da conta ou a fatura fechada. O arquivo chega no seu e-mail.</li><li>No e-mail, abra o arquivo, toque em compartilhar e escolha Salvar em Arquivos. Prefira OFX. CSV e PDF também servem.</li><li>Volte aqui e escolha o arquivo. Nada é salvo antes de você conferir.</li></ol>
    <p class="nota">O arquivo é lido neste iPhone e não vai para nenhum lugar.</p>
  </Folha>;
}

const rotulo = (x: Destino, l: Item['linha'], regra?: string) => x.t === 'gasto' ? x.cat : x.t === 'entrada' ? 'Entrada' : x.t === 'estorno' ? 'Diminui a fatura' : x.t === 'regra' ? regra ?? 'Já previsto' : x.t === 'existe' ? 'Já está no app' : x.t === 'guardado' ? l.centavos < 0 ? 'Vai para a reserva' : 'Volta da reserva' : x.t === 'movimento' ? l.centavos < 0 ? 'Não é gasto' : 'Não é entrada' : 'Não importar';

function Revisao({ a, outro, colunas, salvar, abrirCartao }: { a: Arquivo; outro: () => void; colunas?: () => void; salvar: (itens: Item[], op: { cartao?: string; vence?: Dia | null; usarSaldo?: boolean }, n: number) => Promise<void>; abrirCartao: () => void }) {
  const { doc, hoje, voltar } = useAcoes(), ks = cartoesAtivos(doc.cadastro), ehCartao = a.tipo === 'cartao';
  const [kid, setKid] = useState<string | null>(null), k = ks.find(x => x.id === kid) ?? ks[0], cartao = ehCartao ? k?.id : undefined;
  const [vEsc, setVEsc] = useState<Dia | null>(null), vence = ehCartao && k ? vEsc ?? faturaDoArquivo(a, doc.cadastro, k.id) : null;
  const base = useMemo(() => ehCartao && !k ? [] : propor(doc, a, hoje, cartao, vence), [doc, a, hoje, cartao, vence]);
  const [muda, setMuda] = useState<Record<string, Destino>>({}), chave = `${cartao}|${vence}|`, itens = base.map((x, i) => ({ ...x, i, destino: muda[chave + i] ?? x.destino }));
  const [aberto, setAberto] = useState<number | null>(null), [vis, setVis] = useState({ novo: 60, confira: 60, ja: 0 }), [saldo, setSaldo] = useState<'' | 'banco' | 'app'>(''), [erro, setErro] = useState(false), [salvando, setSalvando] = useState(false);
  const r = useMemo(() => base.length ? aplicar(doc, a, itens, hoje, novoId, { cartao, vence }) : null, [base, muda]);
  if (ehCartao && !k) return <Folha titulo="Antes, cadastre o cartão" fechar={voltar} acao={{ texto: 'Cadastrar cartão', fazer: abrirCartao }}><p class="intro">Este arquivo é uma fatura. Com o dia em que ela fecha e o dia em que vence, cada compra cai no mês certo. Deixe em branco o valor da fatura: ele vem do arquivo.</p></Folha>;

  const nomeRegra = (id: string) => doc.cadastro.regras.find(x => x.id === id)?.desc, n = itens.filter(x => !x.antiga && !['nada', 'existe'].includes(x.destino.t) || x.antiga && x.destino.t !== 'nada').length, grupo = (g: Item['grupo']) => itens.filter(x => x.grupo === g);
  const difere = !!r?.noDia && r.noDia.app !== r.noDia.banco, antesDoInicio = a.tipo === 'conta' && r?.recuou === undefined && itens.some(x => x.linha.dia < doc.cadastro.inicio);
  const novas = grupo('novo'), confira = grupo('confira'), ja = grupo('ja'), dias = a.linhas.map(l => l.dia), de = Math.min(...dias), ate = Math.max(...dias);
  const poe = (i: number, d: Destino) => setMuda({ ...muda, [chave + i]: d });
  const opcoes = (x: (typeof itens)[number]): [string, Destino][] => {
    const sai = x.linha.centavos < 0, usadas = new Set(itens.flatMap(q => q.i !== x.i && q.destino.t === 'regra' ? [`${q.destino.id}:${q.destino.mes}`] : []));
    return [...(sai ? [['Gasto', x.destino.t === 'gasto' ? x.destino : x.proposto.t === 'gasto' ? x.proposto : { t: 'gasto', cat: 'Outros' }]] : ehCartao ? [['Diminui a fatura', { t: 'estorno' }]] : [['Entrada', { t: 'entrada' }]]) as [string, Destino][],
      ...opcoesDeRegra(doc, a, x.linha, hoje).filter(q => !usadas.has(`${q.id}:${q.mes}`)).slice(0, 6).map(q => [q.desc, { t: 'regra', id: q.id, mes: q.mes }] as [string, Destino]),
      ...(ehCartao ? [] : [[sai ? 'Vai para a reserva' : 'Volta da reserva', { t: 'guardado' }], ...doc.cadastro.metas.map(m => [`${sai ? 'Vai para' : 'Volta de'} ${m.nome}`, { t: 'guardado', meta: m.id }]), [sai ? 'Não é gasto' : 'Não é entrada', { t: 'movimento' }]] as [string, Destino][]),
      ['Já está no app', x.proposto.t === 'existe' ? x.proposto : { t: 'existe' }], ['Não importar', { t: 'nada' }]];
  };
  const igual = (p: Destino, q: Destino) => p.t === q.t && (p.t !== 'regra' || q.t !== 'regra' || p.id === q.id) && (p.t !== 'guardado' || q.t !== 'guardado' || p.meta === q.meta);
  const lista = (ls: typeof itens, g: Item['grupo']) => <><ul class="linhas rev">{ls.slice(0, vis[g]).map(x => <li key={x.i} class={aberto === x.i ? 'aberta' : ''}><button type="button" aria-expanded={aberto === x.i} onClick={() => setAberto(aberto === x.i ? null : x.i)}>
      <p>{x.linha.nome}<small>{porExtenso(x.linha.dia)}{x.linha.parcela ? `, ${x.linha.parcela[0]} de ${x.linha.parcela[1]}` : ''}, {minuscula(rotulo(x.destino, x.linha, x.destino.t === 'regra' ? nomeRegra(x.destino.id) : undefined))}{igual(x.destino, x.proposto) && x.motivo && g === 'confira' ? <em>{x.motivo}</em> : null}</small></p><b>{x.linha.centavos > 0 ? '+' : ''}{brl(Math.abs(x.linha.centavos))}</b><span class={aberto === x.i ? 'vira' : ''}><Icone n="abre" s={16} /></span></button>
      {aberto === x.i && <div class="escolha">{g !== 'confira' && x.motivo && <p class="nota-campo">{x.motivo}</p>}<div class="opcoes" role="group" aria-label={`O que é ${x.linha.nome}`}>{opcoes(x).map(([t, d], j) => <button type="button" key={j} class={igual(d, x.destino) ? 'on' : ''} aria-pressed={igual(d, x.destino)} onClick={() => poe(x.i, d)}>{t}</button>)}</div>
        {x.destino.t === 'gasto' && <><span class="rotulo">Categoria</span><Categorias valor={x.destino.cat} mudar={cat => poe(x.i, { t: 'gasto', cat })} /></>}</div>}</li>)}</ul>
    {ls.length > vis[g] && vis[g] > 0 && <button type="button" class="mais" onClick={() => setVis({ ...vis, [g]: vis[g] + 200 })}>Mostrar mais {ls.length - vis[g]}</button>}</>;
  const vai = async () => { if (difere && !saldo) { setErro(true); document.getElementById('qual-saldo')?.scrollIntoView({ block: 'center' }); return; } setSalvando(true); await salvar(itens, { cartao, vence, usarSaldo: saldo === 'banco' }, n); setSalvando(false); };
  const nadaNovo = n === 0 && !difere && ja.length === itens.length && itens.every(x => x.antiga);
  return <Folha titulo={nadaNovo ? 'Tudo deste arquivo já está no app' : n === 0 ? 'Nada novo neste arquivo' : n === 1 ? '1 linha nova para importar' : `${n} linhas para importar`} fechar={voltar} acao={nadaNovo ? undefined : { texto: salvando ? 'Salvando' : n ? `Importar ${n}` : 'Concluir', fazer: vai, ocupado: salvando }}>
    <p class="intro">{ehCartao ? 'Fatura' : 'Extrato'} em {a.formato}, de {porExtenso(de)} a {porExtenso(ate)}. <button type="button" class="ligacao" onClick={outro}>Escolher outro</button></p>
    {ehCartao && ks.length > 1 && <div class="linha-campo"><span class="rotulo">Cartão</span><div class="opcoes" role="group" aria-label="Cartão">{ks.map(x => <button type="button" key={x.id} class={x === k ? 'on' : ''} aria-pressed={x === k} onClick={() => { setKid(x.id); setVEsc(null); setAberto(null); }}>{x.nome}</button>)}</div></div>}
    {ehCartao && vence !== null && (a.vence !== undefined ? <p class="nota-campo">Fatura que vence em {porExtenso(vence)}.</p> : <div class="linha-campo"><span class="rotulo">Quando esta fatura vence</span><div class="opcoes" role="group" aria-label="Quando esta fatura vence">{[-1, 0, 1].map(j => vencimentoDaCompra(somaMeses(ultimaCompra(a) ?? hoje, j), k!)).map(v => <button type="button" key={v} class={partes(v).m === partes(vence).m ? 'on' : ''} aria-pressed={partes(v).m === partes(vence).m} onClick={() => { setVEsc(v); setAberto(null); }}>{porExtenso(v)}</button>)}</div></div>)}
    {r && r.antes !== r.depois && !difere && <p class="passa"><span>Saldo hoje</span><b>{r.antes < 0 ? '−' : ''}{brl(Math.abs(r.antes))}</b><Icone n="depois" s={16} /><b>{r.depois < 0 ? '−' : ''}{brl(Math.abs(r.depois))}</b></p>}
    {difere && <div class="linha-campo" id="qual-saldo"><span class="rotulo">Qual saldo vale em {porExtenso(r!.noDia!.dia)}?</span><Segmentos rotulo="Qual saldo vale" opcoes={[['banco', `Banco: ${r!.noDia!.banco < 0 ? '−' : ''}${brl(Math.abs(r!.noDia!.banco))}`], ['app', `App: ${r!.noDia!.app < 0 ? '−' : ''}${brl(Math.abs(r!.noDia!.app))}`]] as const} valor={saldo} mudar={v => { setSaldo(v); setErro(false); }} />{erro ? <p class="erro" role="alert">Escolha um dos dois para importar</p> : <p class="nota-campo">O do app já conta as linhas deste arquivo.</p>}</div>}
    {r?.recuou !== undefined && <p class="nota-campo">Seu histórico passa a começar em {porExtenso(r.recuou)}. O saldo de hoje continua o mesmo.</p>}
    {antesDoInicio && <p class="nota-campo">O que é de antes de {porExtenso(doc.cadastro.inicio)} aparece no Painel, mas não muda o saldo, porque faltam dias entre o arquivo e o começo do uso.</p>}
    {confira.length > 0 && <><h3 class="lista-t">Confira {confira.length === 1 ? 'esta' : `estas ${confira.length}`}</h3>{lista(confira, 'confira')}</>}
    {novas.length > 0 && <><h3 class="lista-t">{novas.length === 1 ? '1 nova' : `${novas.length} novas`}</h3>{lista(novas, 'novo')}</>}
    {ja.length > 0 && <>{vis.ja > 0 && <h3 class="lista-t">Já estão no app</h3>}{vis.ja > 0 ? lista(ja, 'ja') : <button type="button" class="mais" onClick={() => setVis({ ...vis, ja: 60 })}>{ja.length === 1 ? 'Ver 1 que já está no app' : `Ver ${ja.length} que já estão no app`}</button>}</>}
    {a.naoLidas.length > 0 && <><h3 class="lista-t">{a.naoLidas.length === 1 ? '1 linha que não consegui ler' : `${a.naoLidas.length} linhas que não consegui ler`}</h3><ul class="linhas">{a.naoLidas.slice(0, 20).map((t, i) => <li key={i}><p>{t}</p></li>)}</ul></>}
    {colunas && <button type="button" class="simples" onClick={colunas}>As colunas estão trocadas</button>}
  </Folha>;
}
