import { useEffect, useRef, useState } from 'preact/hooks';
import { abrirBackup, criarBackup, NaoEhBackup, SENHA_MINIMA, SenhaErrada } from '../dados/backup';
import { VersaoNova, type Documento } from '../dados/documento';
import { protegido } from '../dados/guarda';
import { calcular, encerrar, mudarPagamento, mudarSoNoMes, diaDaRegra, proxima, type Compra, type Regra } from '../regras/cadastro';
import { diaDaSemana, inicioDoMes, nomeDoMes, paraIso, partes, porExtenso } from '../regras/datas';
import { brl, lerValor } from '../regras/dinheiro';
import { aprender } from '../regras/interpretar';
import { saldoEm, type Categoria } from '../regras/modelo';
import { mudaCadastro, novoId, useAcoes, type Tela } from './acoes';
import { Campo, Categorias, DataDe, DiaDoMes, lerQuando, Pagamento, Segmentos, Texto, textoDoValor, Valor, Vezes, type DiaDigitado } from './campos';
import { Folha, Linhas } from './Folha';

const comLetraMaiuscula = (t: string) => t && t[0].toUpperCase() + t.slice(1);
export const quandoTexto = (r: Regra) => r.quando.tipo === 'dia' ? `todo dia ${r.quando.n}` : `todo ${r.quando.n}º dia útil`;
const VALOR_RUIM = 'Escreva um valor, por exemplo 80 ou 23,90';
const DIA_RUIM = 'Escreva um dia entre 1 e 31. Dia útil vai até 22';

/** Dois toques para apagar, sem janela no meio do caminho. */
function Apagar({ texto, certeza, fazer }: { texto: string; certeza: string; fazer: () => void }) {
  const [certo, setCerto] = useState(false);
  return <button type="button" class="apagar" onClick={() => certo ? fazer() : setCerto(true)}>{certo ? certeza : texto}</button>;
}

function CorrigirSaldo() {
  const { doc, hoje, muda, voltar } = useAcoes(), atual = saldoEm(calcular(doc.cadastro, hoje), hoje);
  const [t, setT] = useState(textoDoValor(atual)), [neg, setNeg] = useState(atual < 0), [erro, setErro] = useState(false);
  const v = lerValor(t), novo = v === null ? null : neg ? -Math.abs(v) : v, dif = novo === null ? 0 : novo - atual;
  const salvar = async () => {
    if (novo === null) return setErro(true);
    if (!dif || await muda(mudaCadastro(c => ({ ajustes: [...c.ajustes, { id: novoId(), dia: hoje, centavos: dif }] })), 'Saldo corrigido')) voltar();
  };
  return <Folha titulo="Quanto há na conta agora" fechar={voltar} acao={{ texto: 'Salvar saldo', fazer: salvar }}>
    <Campo rotulo="Saldo que aparece no banco" erro={erro && novo === null ? VALOR_RUIM : null} nota={dif ? `${dif > 0 ? 'Aumenta' : 'Diminui'} R$ ${brl(Math.abs(dif))}. Não conta como gasto nem como entrada.` : 'Igual ao que o app calculou.'}>{id => <Valor id={id} valor={t} mudar={setT} menos={neg} foco />}</Campo>
    <Segmentos rotulo="Situação da conta" opcoes={[['pos', 'Tenho saldo'], ['neg', 'Estou negativo']] as const} valor={neg ? 'neg' : 'pos'} mudar={x => setNeg(x === 'neg')} />
  </Folha>;
}

function EditarLancamento({ id }: { id: string }) {
  const { doc, hoje, muda, voltar, abrir } = useAcoes(), c = doc.cadastro;
  const compra = c.compras.find(x => x.id === id), extra = c.extras.find(x => x.id === id), o = compra ?? extra;
  const [valor, setValor] = useState(o ? textoDoValor(o.centavos) : ''), [desc, setDesc] = useState(o?.desc ?? ''), [dia, setDia] = useState(extra?.recebidoEm ?? o?.dia ?? hoje);
  const [cat, setCat] = useState<Categoria>(compra?.cat ?? 'Outros'), [via, setVia] = useState<Compra['via']>(compra?.via ?? 'conta'), [vezes, setVezes] = useState(compra?.vezes ?? 1);
  const [chegou, setChegou] = useState(extra ? extra.recebidoEm !== undefined : true), [erro, setErro] = useState(false);
  if (!o) return null;
  const v = lerValor(valor), futuro = !!extra && chegou && dia > hoje;
  const salvar = async () => {
    if (!v || v < 0 || futuro) return setErro(true);
    const nome = comLetraMaiuscula(desc.trim()) || (extra ? 'Entrada extra' : 'Gasto');
    if (compra && via === 'cartao' && !c.cartoes.length) return abrir({ k: 'cartao' });
    const ok = await muda(d => {
      const n = mudaCadastro(k => compra
        ? { compras: k.compras.map(x => x.id === id ? { ...x, centavos: v, desc: nome, dia, cat, via, vezes: via === 'cartao' ? vezes : 1 } : x) }
        : { extras: k.extras.map(x => x.id === id ? { id, dia, centavos: v, desc: nome, ...(chegou ? { recebidoEm: dia } : {}) } : x) })(d);
      return compra ? { ...n, aprendido: aprender(n.aprendido, compra, { desc: nome, cat, via }) } : n;
    }, 'Mudança salva');
    if (ok) voltar();
  };
  const apagar = async () => { if (await muda(mudaCadastro(k => ({ compras: k.compras.filter(x => x.id !== id), extras: k.extras.filter(x => x.id !== id) })), `${o.desc} apagado`)) voltar(); };
  return <Folha titulo={compra ? 'Editar gasto' : 'Editar entrada'} fechar={voltar} acao={{ texto: 'Salvar', fazer: salvar }}>
    <Campo rotulo="Valor" erro={erro && !v ? VALOR_RUIM : null} nota={compra && via === 'cartao' && vezes > 1 && v ? `${vezes} parcelas de R$ ${brl(Math.floor(v / vezes))}` : undefined}>{i => <Valor id={i} valor={valor} mudar={setValor} />}</Campo>
    <Campo rotulo="Descrição">{i => <Texto id={i} valor={desc} mudar={setDesc} />}</Campo>
    {extra && <Segmentos rotulo="Já recebi?" opcoes={[['sim', 'Já recebi'], ['nao', 'Ainda não']] as const} valor={chegou ? 'sim' : 'nao'} mudar={x => setChegou(x === 'sim')} />}
    <Campo rotulo={extra ? chegou ? 'Recebi em' : 'Previsto para' : 'Data'} erro={futuro ? 'Esta data ainda não chegou. Mude a data ou escolha Ainda não' : null} nota={extra && !chegou ? 'Só entra no saldo quando você marcar como recebido.' : dia < c.inicio ? 'Antes do começo do uso: aparece no Painel, mas não muda o saldo.' : undefined}>{i => <DataDe id={i} valor={dia} mudar={setDia} />}</Campo>
    {compra && <><div class="linha-campo"><span class="rotulo">Categoria</span><Categorias valor={cat} mudar={setCat} /></div>
      <Segmentos rotulo="Como paguei" opcoes={[['conta', 'Débito'], ['cartao', 'Cartão']] as const} valor={via} mudar={setVia} />
      {via === 'cartao' && <div class="linha-campo"><span class="rotulo">Parcelas</span><Vezes valor={vezes} mudar={setVezes} /></div>}</>}
    <Apagar texto={compra ? 'Apagar gasto' : 'Apagar entrada'} certeza="Tocar de novo para apagar" fazer={apagar} />
  </Folha>;
}

function Lancamentos() {
  const { doc, voltar, abrir } = useAcoes(), [n, setN] = useState(60);
  const todos = [...doc.cadastro.compras.map(x => ({ ...x, sinal: '', nota: x.via === 'cartao' ? `cartão${x.vezes > 1 ? ` em ${x.vezes}x` : ''}` : 'débito' })),
    ...doc.cadastro.extras.map(x => ({ ...x, dia: x.recebidoEm ?? x.dia, sinal: '+', nota: x.recebidoEm === undefined ? 'a receber' : 'entrada' }))].reverse().sort((a, b) => b.dia - a.dia);
  return <Folha titulo="Lançamentos" fechar={voltar} rotulo="Voltar">
    {todos.length ? <Linhas itens={todos.slice(0, n).map(x => ({ nome: x.desc, nota: `${porExtenso(x.dia)}, ${x.nota}`, valor: x.sinal + brl(x.centavos), tocar: () => abrir({ k: 'lancamento', id: x.id }) }))} /> : <p class="nota">Nada lançado ainda. Na tela Agora, escreva por exemplo mercado 80.</p>}
    {todos.length > n && <button type="button" class="mais" onClick={() => setN(n + 100)}>Mostrar mais</button>}
  </Folha>;
}

function Pagamentos() {
  const { doc, hoje, voltar, abrir } = useAcoes(), rs = doc.cadastro.regras.filter(r => r.tipo === 'salario').map(r => ({ r, p: proxima(r, hoje) })).filter(x => x.p);
  return <Folha titulo="Salário" fechar={voltar} rotulo="Voltar">
    <Linhas itens={rs.map(({ r, p }) => ({ nome: r.desc, nota: `${quandoTexto(r)}, próximo em ${porExtenso(p!.dia)}`, valor: brl(p!.centavos), tocar: () => abrir({ k: 'pagamento', id: r.id }) }))} />
    {!rs.length && <p class="nota">Nenhum salário cadastrado.</p>}
    <button type="button" class="mais" onClick={() => abrir({ k: 'pagamento' })}>{rs.length ? 'Adicionar outro pagamento' : 'Adicionar salário'}</button>
    {!!rs.length && <p class="nota">Use outro pagamento se você recebe um adiantamento no mês.</p>}
  </Folha>;
}

function EditarPagamento({ id, mes }: { id?: string; mes?: number }) {
  const { doc, hoje, muda, voltar } = useAcoes(), r = doc.cadastro.regras.find(x => x.id === id), prox = r && proxima(r, hoje);
  // A chave do mês vem no fim do id da ocorrência.
  const m = mes ?? (prox ? +prox.id.split(':').pop()! : inicioDoMes(hoje)), nesteMes = r?.so?.[m];
  const atual = r ? nesteMes?.centavos ?? r.valores.reduce((v, x) => x.mes <= m ? x.centavos : v, r.valores[0].centavos) : 0;
  const [valor, setValor] = useState(r ? textoDoValor(atual) : ''), [q, setQ] = useState<DiaDigitado>(r ? { tipo: r.quando.tipo, n: String(r.quando.n) } : { tipo: 'dia', n: '' });
  const [desc, setDesc] = useState(r?.desc ?? (doc.cadastro.regras.some(x => x.tipo === 'salario') ? 'Adiantamento' : 'Salário')), [so, setSo] = useState<'so' | 'todos'>('todos'), [erro, setErro] = useState(false);
  const v = lerValor(valor), quando = lerQuando(q), nomeMes = nomeDoMes(m);
  const dia = quando && (r ? diaDaRegra(quando, m) : [m, inicioDoMes(m + 40)].map(x => diaDaRegra(quando, x)).find(d => d > hoje));
  const salvar = async () => {
    if (!v || v < 0 || !quando) return setErro(true);
    const nome = desc.trim() || 'Salário';
    const ok = await muda(mudaCadastro(c => ({ regras: r
      ? c.regras.flatMap(x => x.id !== r.id ? [x] : so === 'so' ? [mudarSoNoMes(x, m, { centavos: v, dia: diaDaRegra(quando, m) })] : mudarPagamento({ ...x, desc: nome }, m, quando, v, novoId()))
      : [...c.regras, { id: novoId(), desc: nome, tipo: 'salario' as const, quando, desde: hoje + 1, valores: [{ mes: inicioDoMes(hoje), centavos: v }] }] })), 'Salário salvo');
    if (ok) voltar();
  };
  const parar = async () => { if (await muda(mudaCadastro(c => ({ regras: c.regras.flatMap(x => x.id === r!.id ? encerrar(x, hoje) : [x]) })), `${r!.desc} encerrado`)) voltar(); };
  return <Folha titulo={r ? `Mudar ${r.desc.toLowerCase()}` : 'Novo pagamento'} fechar={voltar} acao={{ texto: 'Salvar', fazer: salvar }}>
    <Campo rotulo="Valor que cai na conta" erro={erro && !v ? VALOR_RUIM : null}>{i => <Valor id={i} valor={valor} mudar={setValor} />}</Campo>
    <Campo rotulo="Dia do pagamento" erro={erro && !quando ? DIA_RUIM : null} nota={dia ? `${r ? 'O pagamento' : 'O próximo'} cai em ${porExtenso(dia)}, ${diaDaSemana(dia)}.` : undefined}>{i => <Pagamento id={i} valor={q} mudar={setQ} />}</Campo>
    {r && <div class="linha-campo"><span class="rotulo">A mudança vale</span><Segmentos rotulo="A mudança vale" opcoes={[['so', `Só em ${nomeMes}`], ['todos', `De ${nomeMes} em diante`]] as const} valor={so} mudar={setSo} /></div>}
    {so === 'todos' && <Campo rotulo="Nome">{i => <Texto id={i} valor={desc} mudar={setDesc} max={30} />}</Campo>}
    {r && <Apagar texto="Não recebo mais" certeza="Tocar de novo para encerrar" fazer={parar} />}
  </Folha>;
}

function EditarCartao({ depois, salvarLido }: { depois?: Extract<Tela, { k: 'cartao' }>['depois']; salvarLido: (l: NonNullable<typeof depois>) => void }) {
  const { doc, muda, voltar } = useAcoes(), c = doc.cadastro.cartoes[0];
  const [fecha, setFecha] = useState(c ? String(c.fecha) : ''), [vence, setVence] = useState(c ? String(c.vence) : ''), [erro, setErro] = useState(false);
  const f = lerQuando({ tipo: 'dia', n: fecha })?.n, v = lerQuando({ tipo: 'dia', n: vence })?.n;
  const salvar = async () => {
    if (!f || !v) return setErro(true);
    const ok = await muda(mudaCadastro(k => ({ cartoes: c ? k.cartoes.map(x => x.id === c.id ? { ...x, fecha: f, vence: v } : x) : [{ id: novoId(), nome: 'Cartão', limite: 0, fecha: f, vence: v }] })), depois ? undefined : 'Cartão salvo');
    if (ok) { voltar(); if (depois) salvarLido(depois); }
  };
  return <Folha titulo={c ? 'Seu cartão' : 'Quando vence sua fatura'} fechar={voltar} acao={{ texto: depois ? 'Salvar gasto' : 'Salvar', fazer: salvar }}>
    {!c && <p class="intro">Com esses dois dias, cada compra cai na fatura certa. Você encontra os dois na fatura ou no app do cartão.</p>}
    <Campo rotulo="Dia em que a fatura fecha" erro={erro && !f ? 'Escreva um dia entre 1 e 31' : null} nota="Compras a partir deste dia vão para a próxima fatura.">{i => <DiaDoMes id={i} valor={fecha} mudar={setFecha} rotulo="de cada mês" />}</Campo>
    <Campo rotulo="Dia em que a fatura vence" erro={erro && !v ? 'Escreva um dia entre 1 e 31' : null}>{i => <DiaDoMes id={i} valor={vence} mudar={setVence} rotulo="de cada mês" />}</Campo>
  </Folha>;
}

const Senha = ({ id, valor, mudar, nova }: { id: string; valor: string; mudar: (t: string) => void; nova?: boolean }) => {
  const [ver, setVer] = useState(false);
  return <div class="entrada"><input id={id} {...(ver ? { type: 'text' as const } : { type: 'password' as const })} value={valor} autocomplete={nova ? 'new-password' : 'current-password'} autocapitalize="none" spellcheck={false} maxLength={200} onInput={e => mudar(e.currentTarget.value)} /><button type="button" onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Mostrar'}</button></div>;
};

function Backup() {
  const { doc, hoje, muda, voltar } = useAcoes();
  const [s, setS] = useState(''), [s2, setS2] = useState(''), [erro, setErro] = useState<string | null>(null), [fazendo, setFazendo] = useState(false), [arquivo, setArquivo] = useState<File | null>(null), [baixou, setBaixou] = useState(false);
  const criar = async () => {
    if (s.length < SENHA_MINIMA) return setErro(`Use pelo menos ${SENHA_MINIMA} letras ou números`);
    if (s !== s2) return setErro('As duas senhas estão diferentes. Escreva de novo');
    setErro(null); setFazendo(true);
    try {
      const texto = await criarBackup({ ...doc, ultimoBackup: hoje }, s);
      // Confere se o arquivo abre antes de entregar.
      await abrirBackup(texto, s);
      setArquivo(new File([texto], `relevo-backup-${paraIso(hoje)}.json`, { type: 'application/json' }));
    } catch { setErro('Não consegui criar o backup. Seus dados continuam no iPhone. Feche o app, abra e tente de novo'); }
    setFazendo(false);
  };
  const feito = async () => { if (await muda(d => ({ ...d, ultimoBackup: hoje }))) voltar(); };
  // O iOS só abre a janela de salvar como resposta direta a um toque, por isso são dois passos.
  const guardar = async () => {
    setErro(null);
    if (navigator.canShare?.({ files: [arquivo!] })) {
      try { await navigator.share({ files: [arquivo!] }); setBaixou(true); } catch (e) { if ((e as Error).name !== 'AbortError') setErro('O iPhone não abriu a janela de salvar. Toque de novo'); }
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(arquivo!); a.download = arquivo!.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); setBaixou(true);
    }
  };
  if (arquivo) return <Folha titulo={baixou ? 'O arquivo foi salvo?' : 'Backup pronto'} fechar={voltar} rotulo={baixou ? 'Não salvei' : 'Fechar'} acao={baixou ? { texto: 'Sim, salvei', fazer: feito } : { texto: 'Salvar arquivo', fazer: guardar }}>
    <p class="intro">{baixou ? 'Confira no app Arquivos se ele está lá. Só marco o backup como feito depois que você confirmar.' : 'Toque em Salvar arquivo e escolha Salvar em Arquivos. Na pasta iCloud Drive, ele continua a salvo mesmo se você perder o iPhone.'}</p>
    <Linhas itens={[{ nome: arquivo.name, nota: `${Math.max(1, Math.round(arquivo.size / 1024))} KB, protegido com sua senha` }]} />
    {erro && <p class="erro" role="alert">{erro}</p>}
    {baixou && <button type="button" class="mais" onClick={guardar}>Salvar de novo</button>}
  </Folha>;
  return <Folha titulo="Fazer backup" fechar={voltar} acao={{ texto: fazendo ? 'Criando' : 'Criar backup', fazer: criar, ocupado: fazendo }}>
    <p class="intro">Seus dados ficam só neste iPhone. Se você apagar o app, eles somem. O backup é um arquivo com senha que traz tudo de volta.</p>
    <Campo rotulo="Senha do backup" nota="Se você esquecer a senha, não há como recuperar nem abrir o arquivo.">{i => <Senha id={i} valor={s} mudar={setS} nova />}</Campo>
    <Campo rotulo="Repita a senha" erro={erro}>{i => <Senha id={i} valor={s2} mudar={setS2} nova />}</Campo>
  </Folha>;
}

export function Restaurar({ hoje, temDados, aplicar, voltar }: { hoje: number; temDados: boolean; aplicar: (d: Documento) => Promise<boolean>; voltar: () => void }) {
  const [texto, setTexto] = useState<string | null>(null), [nome, setNome] = useState(''), [s, setS] = useState(''), [erro, setErro] = useState<string | null>(null), [lendo, setLendo] = useState(false), [d, setD] = useState<Documento | null>(null);
  const arq = useRef<HTMLInputElement>(null);
  const escolher = async (f?: File) => { if (!f) return; setErro(null); if (f.size > 50e6) return setErro('Este arquivo é grande demais para ser um backup do Relevo'); setNome(f.name); try { setTexto(await f.text()); } catch { setErro('Não consegui ler o arquivo. Se ele está no iCloud, abra-o uma vez no app Arquivos e tente de novo'); } };
  const abrir = async () => {
    if (texto === null) return arq.current?.click();
    setLendo(true); setErro(null);
    try { setD(await abrirBackup(texto, s)); } catch (e) {
      setErro(e instanceof SenhaErrada ? 'A senha não abre este arquivo. Confira letras maiúsculas e tente de novo' : e instanceof NaoEhBackup ? 'Este arquivo não é um backup do Relevo. Escolha um que comece com relevo-backup'
        : e instanceof VersaoNova ? 'Este backup é de uma versão mais nova do app. Feche o app, abra com internet e tente de novo' : 'O conteúdo deste backup está danificado. Use outro arquivo');
    }
    setLendo(false);
  };
  if (d) {
    const c = d.cadastro, e = calcular(c, Math.max(hoje, c.inicio));
    return <Folha titulo="É este o backup?" fechar={voltar} acao={{ texto: temDados ? 'Trocar meus dados' : 'Restaurar', fazer: async () => { if (await aplicar(d)) voltar(); else setErro('Não consegui salvar no iPhone. Nada foi mudado'); } }}>
      <Linhas itens={[{ nome: 'Saldo', valor: `R$ ${brl(saldoEm(e, e.hoje))}` }, { nome: 'Lançamentos', valor: String(c.compras.length + c.extras.length) }, { nome: 'Uso desde', valor: `${porExtenso(c.inicio)} de ${partes(c.inicio).a}` }, ...(d.ultimoBackup ? [{ nome: 'Backup feito em', valor: `${porExtenso(d.ultimoBackup)} de ${partes(d.ultimoBackup).a}` }] : [])]} />
      {temDados && <p class="nota">Os dados que estão no app agora serão trocados pelos do backup.</p>}{erro && <p class="erro" role="alert">{erro}</p>}
    </Folha>;
  }
  return <Folha titulo="Restaurar backup" fechar={voltar} acao={{ texto: texto === null ? 'Escolher arquivo' : lendo ? 'Abrindo' : 'Abrir backup', fazer: abrir, ocupado: lendo }}>
    <p class="intro">Escolha o arquivo no app Arquivos. O nome começa com relevo-backup.</p>
    <input ref={arq} type="file" class="so-leitor" tabIndex={-1} aria-label="Arquivo de backup" onChange={e => escolher(e.currentTarget.files?.[0])} />
    {texto !== null && <><Linhas itens={[{ nome, nota: 'Tocar para escolher outro', tocar: () => arq.current?.click() }]} /><Campo rotulo="Senha do backup">{i => <Senha id={i} valor={s} mudar={setS} />}</Campo></>}
    {erro && <p class="erro" role="alert">{erro}</p>}
  </Folha>;
}

export const diasSemBackup = (d: Documento, hoje: number) => hoje - (d.ultimoBackup ?? d.cadastro.inicio);

function Ajustes() {
  const { doc, hoje, exemplo, voltar, abrir, sairDoExemplo, comecarDoZero } = useAcoes(), c = doc.cadastro, cartao = c.cartoes[0];
  const [prot, setProt] = useState<boolean | null>(null);
  useEffect(() => { protegido().then(setProt); }, []);
  const dias = diasSemBackup(doc, hoje), n = c.compras.length + c.extras.length;
  return <Folha titulo="Ajustes" fechar={voltar}>
    <Linhas itens={[
      { nome: 'Salário', nota: 'Valor, dia e outros pagamentos', tocar: () => abrir({ k: 'pagamentos' }) },
      { nome: 'Corrigir saldo', nota: 'Quando o app e o banco não batem', tocar: () => abrir({ k: 'saldo' }) },
      { nome: 'Lançamentos', nota: n === 1 ? '1 gasto ou entrada' : `${n} gastos e entradas`, tocar: () => abrir({ k: 'lancamentos' }) },
      { nome: 'Cartão', nota: cartao ? `fecha dia ${cartao.fecha}, vence dia ${cartao.vence}` : 'Dias da fatura', tocar: () => abrir({ k: 'cartao' }) },
      ...(exemplo ? [] : [
        { nome: 'Fazer backup', nota: doc.ultimoBackup === null ? 'Nenhum backup feito ainda' : dias <= 0 ? 'Último feito hoje' : `Último há ${dias} ${dias === 1 ? 'dia' : 'dias'}`, tocar: () => abrir({ k: 'backup' }) },
        { nome: 'Restaurar backup', nota: 'Trazer os dados de um arquivo', tocar: () => abrir({ k: 'restaurar' }) }]),
    ]} />
    {exemplo ? <><p class="nota">Você está vendo dados fictícios. O que mudar aqui some ao sair.</p><button type="button" class="mais" onClick={sairDoExemplo}>Sair do exemplo</button></> : <>
      <p class="nota">Seus dados ficam só neste iPhone. {prot === true ? 'O iPhone confirmou que não vai apagá-los sozinho.' : prot === false ? 'O iPhone não garantiu que nunca vai apagá-los sozinho, então o backup semanal importa.' : ''}</p>
      <Apagar texto="Apagar tudo e começar do zero" certeza="Tocar de novo apaga todos os dados" fazer={comecarDoZero} /></>}
  </Folha>;
}

export function TelaAberta({ t, salvarLido, restaurar }: { t: Tela; salvarLido: (l: any) => void; restaurar: (d: Documento) => Promise<boolean> }) {
  const { hoje, voltar } = useAcoes();
  switch (t.k) {
    case 'ajustes': return <Ajustes />;
    case 'saldo': return <CorrigirSaldo />;
    case 'lancamentos': return <Lancamentos />;
    case 'lancamento': return <EditarLancamento id={t.id} />;
    case 'pagamentos': return <Pagamentos />;
    case 'pagamento': return <EditarPagamento id={t.id} mes={t.mes} />;
    case 'cartao': return <EditarCartao depois={t.depois} salvarLido={salvarLido} />;
    case 'backup': return <Backup />;
    case 'restaurar': return <Restaurar hoje={hoje} temDados aplicar={restaurar} voltar={voltar} />;
  }
}
