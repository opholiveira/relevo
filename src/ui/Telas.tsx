import { useEffect, useRef, useState } from 'preact/hooks';
import { abrirBackup, criarBackup, NaoEhBackup, SENHA_MINIMA, SenhaErrada } from '../dados/backup';
import { VersaoNova, type Documento } from '../dados/documento';
import { protegido } from '../dados/guarda';
import { calcular, type Compra } from '../regras/cadastro';
import { paraIso, partes, porExtenso } from '../regras/datas';
import { brl, lerValor } from '../regras/dinheiro';
import { aprender } from '../regras/interpretar';
import { saldoEm, type Categoria } from '../regras/modelo';
import { mudaCadastro, novoId, useAcoes, type Tela } from './acoes';
import { Campo, Categorias, DataDe, Segmentos, Texto, textoDoValor, Valor, Vezes } from './campos';
import { VerFechamento } from './Fechamento';
import { Folha, Linhas } from './Folha';
import { EditarInvestimento, EditarMeta, EditarReserva, Guardar } from './FolhasPatrimonio';
import { Importar } from './Importar';
import { AjustarTrava } from './Trava';
import { Acerto, Adicionar, EditarCartao, EditarRegra, EmAndamento, Forma, VerFaturas } from './FolhasCompromissos';

export const comLetraMaiuscula = (t: string) => t && t[0].toUpperCase() + t.slice(1);
export const VALOR_RUIM = 'Escreva um valor, por exemplo 80 ou 23,90';
export const DIA_RUIM = 'Escreva um dia entre 1 e 31. Dia útil vai até 22';

const nomeDoGuardado = (c: Documento['cadastro'], g: Documento['cadastro']['guardados'][number]) => `${g.fora ? 'Valor informado' : g.centavos > 0 ? 'Guardado' : 'Retirado'}: ${c.metas.find(m => m.id === g.meta)?.nome ?? g.inv ?? 'Reserva'}`;
/** Dois toques para apagar, sem janela no meio do caminho. */
export function Apagar({ texto, certeza, fazer }: { texto: string; certeza: string; fazer: () => void }) {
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
  const { doc, hoje, muda, voltar } = useAcoes(), c = doc.cadastro;
  const compra = c.compras.find(x => x.id === id), extra = c.extras.find(x => x.id === id), o = compra ?? extra;
  const [valor, setValor] = useState(o ? textoDoValor(o.centavos) : ''), [desc, setDesc] = useState(o?.desc ?? ''), [dia, setDia] = useState(extra?.recebidoEm ?? o?.dia ?? hoje);
  const [cat, setCat] = useState<Categoria>(compra?.cat ?? 'Outros'), [por, setPor] = useState(compra?.via === 'cartao' ? compra.cartao ?? c.cartoes[0]?.id ?? 'conta' : 'conta'), [vezes, setVezes] = useState(compra?.vezes ?? 1);
  const [chegou, setChegou] = useState(extra ? extra.recebidoEm !== undefined : true), [erro, setErro] = useState(false);
  const g = c.guardados.find(x => x.id === id), aj = c.ajustes.find(x => x.id === id);
  if (!o && (g || aj)) { const x = (g ?? aj)!, nome = g ? nomeDoGuardado(c, g) : aj!.desc ?? 'Correção do saldo';
    return <Folha titulo={nome} fechar={voltar}><Linhas itens={[{ nome: porExtenso(x.dia), nota: g?.fora ? 'Não mexeu no saldo da conta' : 'Mexeu no saldo, sem contar como gasto nem entrada', valor: brl(Math.abs(x.centavos)) }]} />
      <Apagar texto="Apagar" certeza="Tocar de novo para apagar" fazer={async () => { if (await muda(mudaCadastro(k => ({ guardados: k.guardados.filter(q => q.id !== id), ajustes: k.ajustes.filter(q => q.id !== id) })), `${nome} apagado`)) voltar(); }} /></Folha>; }
  if (!o) return null;
  const via: Compra['via'] = por === 'conta' ? 'conta' : 'cartao';
  const v = lerValor(valor), futuro = !!extra && chegou && dia > hoje;
  const salvar = async () => {
    if (!v || v < 0 || futuro) return setErro(true);
    const nome = comLetraMaiuscula(desc.trim()) || (extra ? 'Entrada extra' : 'Gasto');
    const ok = await muda(d => {
      const n = mudaCadastro(k => compra
        ? { compras: k.compras.map(x => x.id === id ? { ...x, centavos: v, desc: nome, dia, cat, fatura: x.dia === dia && x.cartao === por ? x.fatura : undefined, via, cartao: via === 'cartao' ? por : undefined, vezes: via === 'cartao' ? vezes : 1 } : x) }
        : { extras: k.extras.map(x => x.id === id ? { id, dia, centavos: v, desc: nome, ...(x.banco ? { banco: true as const } : {}), ...(chegou ? { recebidoEm: dia } : {}) } : x) })(d);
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
      <div class="linha-campo"><span class="rotulo">Como paguei</span><Forma valor={por} mudar={setPor} /></div>
      {via === 'cartao' && <div class="linha-campo"><span class="rotulo">Parcelas</span><Vezes valor={vezes} mudar={setVezes} /></div>}</>}
    <Apagar texto={compra ? 'Apagar gasto' : 'Apagar entrada'} certeza="Tocar de novo para apagar" fazer={apagar} />
  </Folha>;
}

function Lancamentos() {
  const { doc, voltar, abrir } = useAcoes(), [n, setN] = useState(60);
  const todos = [...doc.cadastro.compras.map(x => ({ ...x, sinal: '', nota: x.via === 'cartao' ? `cartão${x.vezes > 1 ? ` em ${x.vezes}x` : ''}` : 'débito' })),
    ...doc.cadastro.extras.map(x => ({ ...x, dia: x.recebidoEm ?? x.dia, sinal: '+', nota: x.recebidoEm === undefined ? 'a receber' : 'entrada' })),
    ...doc.cadastro.guardados.map(x => ({ ...x, desc: nomeDoGuardado(doc.cadastro, x), centavos: Math.abs(x.centavos), sinal: '', nota: 'reserva, meta ou investimento' })),
    ...doc.cadastro.ajustes.map(x => ({ ...x, desc: x.desc ?? 'Correção do saldo', centavos: Math.abs(x.centavos), sinal: x.centavos < 0 ? '−' : '+', nota: 'não é gasto nem entrada' }))].reverse().sort((a, b) => b.dia - a.dia);
  return <Folha titulo="Lançamentos" fechar={voltar} rotulo="Voltar">
    {todos.length ? <Linhas itens={todos.slice(0, n).map(x => ({ nome: x.desc, nota: `${porExtenso(x.dia)}, ${x.nota}`, valor: x.sinal + brl(x.centavos), tocar: () => abrir({ k: 'lancamento', id: x.id }) }))} /> : <p class="nota">Nada lançado ainda. Na tela Agora, escreva por exemplo mercado 80.</p>}
    {todos.length > n && <button type="button" class="mais" onClick={() => setN(n + 100)}>Mostrar mais</button>}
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
  const { doc, hoje, exemplo, trava, voltar, abrir, sairDoExemplo, comecarDoZero } = useAcoes(), c = doc.cadastro;
  const [prot, setProt] = useState<boolean | null>(null);
  useEffect(() => { protegido().then(setProt); }, []);
  const dias = diasSemBackup(doc, hoje), n = c.compras.length + c.extras.length;
  return <Folha titulo="Ajustes" fechar={voltar}>
    <Linhas itens={[
      { nome: 'Corrigir saldo', nota: 'Quando o app e o banco não batem', tocar: () => abrir({ k: 'saldo' }) },
      { nome: 'Lançamentos', nota: n === 1 ? '1 gasto ou entrada' : `${n} gastos e entradas`, tocar: () => abrir({ k: 'lancamentos' }) },
      ...(exemplo ? [] : [
        { nome: 'Importar do banco', nota: 'Extrato ou fatura em OFX, CSV ou PDF', tocar: () => abrir({ k: 'importar' }) },
        { nome: 'Fazer backup', nota: doc.ultimoBackup === null ? 'Nenhum backup feito ainda' : dias <= 0 ? 'Último feito hoje' : `Último há ${dias} ${dias === 1 ? 'dia' : 'dias'}`, tocar: () => abrir({ k: 'backup' }) },
        { nome: 'Restaurar backup', nota: 'Trazer os dados de um arquivo', tocar: () => abrir({ k: 'restaurar' }) },
        { nome: 'Bloquear com Face ID', nota: trava.ativa ? 'Ligado' : 'Desligado', tocar: () => abrir({ k: 'trava' }) }]),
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
    case 'fechamento': return <VerFechamento mes={t.mes} />;
    case 'adicionar': return <Adicionar />;
    case 'regra': return <EditarRegra id={t.id} mes={t.mes} tipo={t.tipo} />;
    case 'faturas': return <VerFaturas id={t.id} />;
    case 'acerto': return <Acerto id={t.id} vence={t.vence} />;
    case 'andamento': return <EmAndamento />;
    case 'cartao': return <EditarCartao id={t.id} depois={t.depois} segue={t.segue} salvarLido={salvarLido} />;
    case 'backup': return <Backup />;
    case 'importar': return <Importar />;
    case 'guardar': return <Guardar para={t.para} />;
    case 'reserva': return <EditarReserva />;
    case 'meta': return <EditarMeta id={t.id} />;
    case 'investimento': return <EditarInvestimento nome={t.nome} />;
    case 'trava': return <AjustarTrava />;
    case 'restaurar': return <Restaurar hoje={hoje} temDados aplicar={restaurar} voltar={voltar} />;
  }
}
