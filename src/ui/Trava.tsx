import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { gravarTrava, lerTrava } from '../dados/guarda';
import { abrirComCodigo, abrirComRosto, CODIGO_MINIMO, criarTrava, podeUsar, type DadosDaTrava } from '../dados/trava';
import { useAcoes } from './acoes';
import { Campo } from './campos';
import { Folha } from './Folha';
import { Icone } from './icones';

export interface Trava { ativa: boolean; fechada: boolean; dados: DadosDaTrava | null; abrir: () => void; ligar: (codigo: string) => Promise<void>; tirar: () => Promise<void> }
/** Volta a pedir o rosto depois de um minuto fora do app. */
const ESPERA = 60_000;

export function useTrava(): Trava {
  const [dados, setDados] = useState<DadosDaTrava | null>(null), [fechada, setFechada] = useState(true), saiu = useRef(0), tem = useRef(false);
  tem.current = !!dados;
  // Se a trava não puder ser lida, o app abre: ela protege a tela, e não pode prender os dados.
  useEffect(() => { lerTrava().then(t => { setDados(t ?? null); setFechada(!!t); }, () => setFechada(false)); }, []);
  useEffect(() => {
    const v = () => {
      if (!tem.current) return;
      // Esconde os valores na troca de apps.
      document.documentElement.classList.toggle('escondido', document.hidden);
      if (document.hidden) saiu.current = Date.now(); else if (saiu.current && Date.now() - saiu.current >= ESPERA) setFechada(true);
    };
    document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v);
  }, []);
  return { ativa: !!dados, fechada, dados, abrir: () => { saiu.current = 0; setFechada(false); },
    ligar: async codigo => { const t = await criarTrava(codigo); await gravarTrava(t); setDados(t); }, tirar: async () => { await gravarTrava(null).catch(() => {}); setDados(null); setFechada(false); } };
}

const Codigo = ({ id, valor, mudar, novo }: { id: string; valor: string; mudar: (t: string) => void; novo?: boolean }) => <div class="entrada"><input id={id} type="password" value={valor} autocomplete={novo ? 'new-password' : 'current-password'} autocapitalize="none" maxLength={60} onInput={e => mudar(e.currentTarget.value)} /></div>;

export function Travado({ trava }: { trava: Trava }) {
  const [erro, setErro] = useState<string | null>(null), [comCodigo, setComCodigo] = useState(false), [c, setC] = useState(''), [vendo, setVendo] = useState(false), h = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { h.current?.focus(); }, [trava.dados]);
  if (!trava.dados) return null;
  const rosto = async () => {
    setErro(null); setVendo(true);
    try { if (await abrirComRosto(trava.dados!)) return trava.abrir(); setErro('O iPhone não confirmou que é você. Tente de novo'); } catch { setErro('Não deu para usar o Face ID. Tente de novo ou use o código'); }
    setVendo(false);
  };
  const codigo = async () => { setVendo(true); if (await abrirComCodigo(trava.dados!, c)) return trava.abrir(); setErro('Este não é o código. Confira e tente de novo'); setVendo(false); };
  return <form class="tela comeco travado" noValidate onSubmit={e => { e.preventDefault(); comCodigo ? codigo() : rosto(); }}>
    <Icone n="cadeado" s={40} /><h1 ref={h} tabIndex={-1}>Relevo bloqueado</h1>
    {comCodigo && <Campo rotulo="Código que você criou" erro={erro} nota="Sem o Face ID e sem o código, só dá para reinstalar o app e restaurar um backup.">{i => <Codigo id={i} valor={c} mudar={setC} />}</Campo>}
    {!comCodigo && erro && <p class="erro" role="alert">{erro}</p>}
    <div class="comeco-pe"><button class="principal" disabled={vendo && comCodigo}>{comCodigo ? 'Desbloquear' : 'Desbloquear com Face ID'}</button>
      <button type="button" class="simples" onClick={() => { setComCodigo(!comCodigo); setErro(null); setVendo(false); }}>{comCodigo ? 'Usar o Face ID' : 'Usar o código'}</button></div>
  </form>;
}

export function AjustarTrava() {
  const { trava, voltar } = useAcoes(), [pode, setPode] = useState<boolean | null>(null), [c, setC] = useState(''), [c2, setC2] = useState(''), [erro, setErro] = useState<string | null>(null), [fazendo, setFazendo] = useState(false);
  useEffect(() => { podeUsar().then(setPode); }, []);
  const ligar = async () => {
    if (c.length < CODIGO_MINIMO) return setErro(`Use pelo menos ${CODIGO_MINIMO} letras ou números`);
    if (c !== c2) return setErro('Os dois códigos estão diferentes. Escreva de novo');
    setErro(null); setFazendo(true);
    try { await trava.ligar(c); voltar(); } catch { setErro('O iPhone não concluiu o Face ID. O bloqueio continua desligado. Confira se as Senhas do iCloud estão ligadas em Ajustes e tente de novo'); setFazendo(false); }
  };
  const honesto = <><p class="nota"><b>Protege</b> de quem pega o iPhone já desbloqueado e tenta abrir o Relevo.</p>
    <p class="nota perto"><b>Não protege</b> de quem sabe o código do seu iPhone, porque ele também serve no lugar do rosto. E não criptografa os dados: quem faz isso é o bloqueio do próprio iPhone.</p></>;
  if (trava.ativa) return <Folha titulo="O Relevo pede o Face ID para abrir" fechar={voltar}><p class="intro">Ele pede ao abrir e depois de um minuto fora do app.</p>{honesto}<button type="button" class="mais" onClick={async () => { await trava.tirar(); voltar(); }}>Desligar o bloqueio</button></Folha>;
  if (pode === false) return <Folha titulo="O bloqueio não funciona aqui" fechar={voltar}><p class="intro">Este aparelho não ofereceu o Face ID para o app. Confira se ele está ligado nos Ajustes do iPhone, em Face ID e Código.</p></Folha>;
  return <Folha titulo="Pedir o Face ID para abrir" fechar={voltar} acao={{ texto: fazendo ? 'Ligando' : 'Ligar bloqueio', fazer: ligar, ocupado: fazendo || pode === null }}>
    <p class="intro">Crie um código só do Relevo. Ele abre o app se o Face ID falhar.</p>
    <Campo rotulo="Código">{i => <Codigo id={i} valor={c} mudar={setC} novo />}</Campo><Campo rotulo="Repita o código" erro={erro}>{i => <Codigo id={i} valor={c2} mudar={setC2} novo />}</Campo>{honesto}
    <p class="nota">O iPhone vai pedir para salvar uma chave de acesso chamada Relevo. Não apague essa chave.</p>
  </Folha>;
}
