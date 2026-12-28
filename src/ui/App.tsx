import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { comCadastro, VersaoNova, type Documento } from '../dados/documento';
import { apagar, gravar, ler, protegido } from '../dados/guarda';
import { cadastroFicticio } from '../demo/dados';
import { calcular } from '../regras/cadastro';
import { cartoesAtivos } from '../regras/compromissos';
import { hojeLocal } from '../regras/datas';
import { brl } from '../regras/dinheiro';
import { aprender, type Lido } from '../regras/interpretar';
import { acertarMetas } from '../regras/metas';
import { Contexto, novoId, type Acoes, type Tela } from './acoes';
import { Agora } from './Agora';
import { Compromissos } from './Compromissos';
import { Comecar, Instalar, instalado } from './Comecar';
import { Icone } from './icones';
import { Lancar } from './Lancar';
import { Painel } from './Painel';
import { Patrimonio } from './Patrimonio';
import { Travado, useTrava } from './Trava';
import { TelaAberta } from './Telas';

/** Um lançamento lido do texto, e como o app tinha entendido antes das correções. */
export type Novo = Lido & { antes?: Pick<Lido, 'cat' | 'via'> };

export function App() {
  const [hoje, setHoje] = useState(hojeLocal), [aba, setAba] = useState<'agora' | 'painel' | 'compromissos' | 'patrimonio'>('agora');
  const [doc, setDoc] = useState<Documento | null>(null), [ficticio, setFicticio] = useState<Documento | null>(null);
  const [fase, setFase] = useState<'abrindo' | 'erro' | 'nova' | 'pronto'>('abrindo'), [noNavegador, setNoNavegador] = useState(false);
  const [pilha, setPilha] = useState<Tela[]>([]), [recado, setRecado] = useState<{ texto: string; antes?: Documento } | null>(null), relogio = useRef(0), [limpo, setLimpo] = useState(0);
  const exemplo = !!ficticio, ativo = ficticio ?? doc;
  // A versão mais nova, e uma fila: duas mudanças seguidas nunca se atropelam.
  const atual = useRef<Documento | null>(null), fila = useRef<Promise<unknown>>(Promise.resolve()), modo = useRef(false);
  atual.current = ativo; modo.current = exemplo;

  const abre = () => { setFase('abrindo'); ler().then(d => { setDoc(d); setFase('pronto'); if (d) protegido(true); }, e => setFase(e instanceof VersaoNova ? 'nova' : 'erro')); };
  useEffect(abre, []);
  // O app pode ficar aberto de um dia para o outro.
  useEffect(() => { const v = () => setHoje(hojeLocal()); document.addEventListener('visibilitychange', v); const r = setInterval(v, 60000); return () => { document.removeEventListener('visibilitychange', v); clearInterval(r); }; }, []);
  // Tudo o que fica preso embaixo sobe com o teclado do iOS.
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const ajusta = () => {
      const escrevendo = document.activeElement instanceof HTMLInputElement, teclado = escrevendo ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0;
      document.documentElement.style.setProperty('--teclado', `${teclado}px`);
      document.documentElement.classList.toggle('digitando', teclado > 120);
    };
    v.addEventListener('resize', ajusta); v.addEventListener('scroll', ajusta); addEventListener('focusin', ajusta); addEventListener('focusout', ajusta);
    return () => { v.removeEventListener('resize', ajusta); v.removeEventListener('scroll', ajusta); removeEventListener('focusin', ajusta); removeEventListener('focusout', ajusta); };
  }, []);

  const mostra = (r: typeof recado) => { clearTimeout(relogio.current); setRecado(r); if (r) relogio.current = window.setTimeout(() => setRecado(null), 7000); };
  const muda: Acoes['muda'] = (f, texto) => {
    const vez = fila.current.then(async () => {
      const antes = atual.current!, feito = f(antes), novo = { ...feito, cadastro: acertarMetas(feito.cadastro, Math.max(hojeLocal(), feito.cadastro.inicio)) };
      if (!modo.current) try { await gravar(novo); } catch { mostra({ texto: 'Não consegui salvar. Veja se há espaço livre no iPhone e tente de novo' }); return false; }
      atual.current = novo; (modo.current ? setFicticio : setDoc)(novo);
      if (texto) mostra({ texto, antes });
      return true;
    });
    fila.current = vez; return vez;
  };
  const trava = useTrava();
  const estado = useMemo(() => ativo && calcular(ativo.cadastro, Math.max(hoje, ativo.cadastro.inicio)), [ativo?.cadastro, hoje]);

  const guardaLido = (l: Novo) => muda(d => {
    const id = novoId(), c = d.cadastro, { centavos, desc, dia } = l;
    const cadastro = l.tipo === 'extra'
      ? { ...c, extras: [...c.extras, { id, dia, centavos, desc, ...(l.previsto ? {} : { recebidoEm: dia }) }] }
      : { ...c, compras: [...c.compras, { id, dia, centavos, desc, cat: l.cat, via: l.via, vezes: l.via === 'cartao' ? l.vezes : 1, ...(l.via === 'cartao' ? { cartao: l.cartao ?? (cartoesAtivos(c)[0] ?? c.cartoes[0]).id } : {}) }] };
    return { ...d, cadastro, aprendido: l.antes && l.tipo === 'gasto' ? aprender(d.aprendido, l.antes, l) : d.aprendido };
  }, l.tipo === 'extra' ? l.previsto ? `A receber: ${l.desc}, R$ ${brl(l.centavos)}` : `Entrada salva: ${l.desc}, R$ ${brl(l.centavos)}`
    : l.dia < atual.current!.cadastro.inicio && l.via === 'conta' ? 'Gasto salvo. Ele já estava no saldo que você informou' : `Gasto salvo: ${l.desc}, R$ ${brl(l.centavos)}`);
  const salvar = async (l: Novo) => {
    // O cartão só é pedido na primeira compra com ele.
    if (l.tipo === 'gasto' && l.via === 'cartao' && !cartoesAtivos(ativo!.cadastro).length) { abrir({ k: 'cartao', depois: l }); return false; }
    return guardaLido(l);
  };
  // Salvo depois de cadastrar o cartão: só agora o campo pode ser limpo.
  const salvaDepois = async (l: Novo) => { if (await guardaLido(l)) setLimpo(n => n + 1); };
  const desfazer = async () => { const a = recado?.antes; mostra(null); if (a) await muda(() => a); };
  const abrir = (t: Tela, troca = false) => { mostra(null); setPilha(p => [...(troca ? p.slice(0, -1) : p), t]); }, voltar = () => setPilha(p => p.slice(0, -1));
  const troca = () => { setPilha([]); mostra(null); setAba('agora'); };
  const vai = async (d: Documento) => { try { await gravar(d); } catch { return false; } troca(); setDoc(d); setFicticio(null); protegido(true); return true; };

  if (trava.fechada) return <main><Travado trava={trava} /></main>;
  if (fase !== 'pronto') return fase === 'abrindo' ? null : <div class="tela comeco"><h1>{fase === 'nova' ? 'Atualize o app' : 'Não consegui abrir seus dados'}</h1>
    <p class="intro">{fase === 'nova' ? 'Seus dados estão salvos em uma versão mais nova do Relevo. Feche o app e abra de novo com internet.' : 'Eles não foram apagados nem mudados. Feche o app, abra de novo e, se continuar, reinicie o iPhone.'}</p>
    <div class="comeco-pe"><button class="principal" onClick={abre}>Tentar de novo</button></div></div>;
  const verExemplo = () => { troca(); setFicticio(comCadastro(cadastroFicticio(hoje))); };
  if (!ativo || !estado) return <main>{!instalado() && !noNavegador ? <Instalar seguir={() => setNoNavegador(true)} exemplo={verExemplo} /> : <Comecar hoje={hoje} salvar={vai} exemplo={verExemplo} />}</main>;

  const acoes: Acoes = {
    doc: ativo, estado, hoje: estado.hoje, exemplo, trava, muda, abrir, voltar, sairDoExemplo: () => { troca(); setFicticio(null); },
    comecarDoZero: async () => { try { await apagar(); troca(); setDoc(null); trava.tirar(); } catch { mostra({ texto: 'Não consegui apagar. Feche o app e tente de novo' }); } },
  };
  const aberta = pilha[pilha.length - 1];
  // Fora das folhas, o aviso ocupa lugar próprio acima do campo, sem cobrir as opções do próximo gasto.
  const aviso = recado && <div key="aviso" class={`recado${aberta ? ' alto' : ''}`} role="status"><span>{recado.texto}</span>{recado.antes && <button onClick={desfazer}>Desfazer</button>}</div>;
  return <Contexto.Provider value={acoes}>
    <main inert={!!aberta}>{aba === 'agora' ? <Agora key={`${estado.hoje}${exemplo}`} e={estado} /> : aba === 'painel' ? <Painel key={`${estado.hoje}${exemplo}`} e={estado} /> : aba === 'compromissos' ? <Compromissos key={`${estado.hoje}${exemplo}`} e={estado} /> : <Patrimonio key={`${estado.hoje}${exemplo}`} e={estado} />}</main>
    <footer class="pe" inert={!!aberta}>
      {!aberta && aviso}
      {/* Fica montado para não perder o que estava sendo escrito. */}
      <div hidden={aba === 'compromissos' || aba === 'patrimonio'}><Lancar key={`${exemplo}${limpo}`} hoje={estado.hoje} aprendido={ativo.aprendido} cartoes={cartoesAtivos(ativo.cadastro)} salvar={salvar} /></div>
      {aba === 'compromissos' && <button class="principal novo" onClick={() => abrir({ k: 'adicionar' })}>Adicionar</button>}
      {aba === 'patrimonio' && <button class="principal novo" onClick={() => abrir({ k: 'guardar' })}>Guardar ou retirar</button>}
      <nav aria-label="Telas">{([['agora', 'Agora'], ['painel', 'Painel'], ['compromissos', 'Compromissos'], ['patrimonio', 'Patrimônio']] as const).map(([k, t]) => <button key={k} class={aba === k ? 'on' : ''} aria-current={aba === k ? 'page' : undefined} onClick={() => setAba(k)}><Icone n={k} /><span>{t}</span></button>)}</nav>
      {exemplo && <button class="ficticio" onClick={acoes.sairDoExemplo}>Dados fictícios. <b>Sair do exemplo</b></button>}
    </footer>
    {pilha.map((t, i) => <div key={`${i}${JSON.stringify(t)}`} class="camada" inert={i < pilha.length - 1}><TelaAberta t={t} salvarLido={salvaDepois} restaurar={async d => muda(() => d, 'Backup restaurado').then(ok => { if (ok) setPilha([]); return ok; })} /></div>)}
    {aberta && aviso}
  </Contexto.Provider>;
}
