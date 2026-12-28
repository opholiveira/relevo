import { useState } from 'preact/hooks';
import { comCadastro, type Documento } from '../dados/documento';
import { diaDaRegra, type Regra } from '../regras/cadastro';
import { diaDaSemana, inicioDoMes, porExtenso, somaMeses, type Dia } from '../regras/datas';
import { lerValor } from '../regras/dinheiro';
import { novoId } from './acoes';
import { Campo, lerQuando, Pagamento, Segmentos, Valor, type DiaDigitado } from './campos';
import { Icone } from './icones';
import { Restaurar } from './Telas';

export const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function Instalar({ seguir, exemplo }: { seguir: () => void; exemplo: () => void }) {
  return <div class="tela comeco"><h1>Coloque o Relevo na Tela de Início</h1>
    <p class="intro">Faça isso antes de cadastrar qualquer coisa. O app instalado e o Safari guardam dados separados, e o que você escrever aqui não vai junto.</p>
    <ol class="passos"><li>Toque em <b>Compartilhar</b> <Icone n="compartilhar" s={20} /> Se não aparecer, toque antes nos três pontinhos.</li><li>Role e toque em <b>Adicionar à Tela de Início</b>.</li><li>Toque em <b>Adicionar</b> e abra pelo ícone.</li></ol>
    <div class="comeco-pe"><button class="principal" onClick={exemplo}>Ver com dados fictícios</button><button class="simples" onClick={seguir}>Usar aqui no navegador mesmo</button></div></div>;
}

export function Comecar({ hoje, salvar, exemplo }: { hoje: Dia; salvar: (d: Documento) => Promise<boolean>; exemplo: () => void }) {
  const [saldo, setSaldo] = useState(''), [neg, setNeg] = useState(false), [sal, setSal] = useState(''), [q, setQ] = useState<DiaDigitado>({ tipo: 'dia', n: '' });
  const [caiu, setCaiu] = useState<'sim' | 'nao'>('sim'), [erro, setErro] = useState(false), [falhou, setFalhou] = useState(false), [rest, setRest] = useState(false);
  const s = lerValor(saldo), v = lerValor(sal), quando = lerQuando(q), mes = inicioDoMes(hoje);
  const eHoje = !!quando && diaDaRegra(quando, mes) === hoje, desde = eHoje && caiu === 'nao' ? hoje : hoje + 1;
  const prox = quando && [mes, somaMeses(mes, 1)].map(m => diaDaRegra(quando, m)).find(d => d >= desde);
  const comecar = async () => {
    if (s === null || !v || v < 0 || !quando) return setErro(true);
    const regra: Regra = { id: novoId(), desc: 'Salário', tipo: 'salario', quando, desde, valores: [{ mes, centavos: v }] };
    setFalhou(!await salvar(comCadastro({ inicio: hoje, saldoInicial: neg ? -Math.abs(s) : s, reservaInicial: 0, cartoes: [], regras: [regra], compras: [], extras: [], ajustes: [], investimentos: [], metas: [], guardados: [], importados: [] })));
  };
  if (rest) return <Restaurar hoje={hoje} temDados={false} aplicar={salvar} voltar={() => setRest(false)} />;
  return <form class="tela comeco" noValidate onSubmit={e => { e.preventDefault(); comecar(); }}><h1>Três respostas e o app já funciona</h1>
    <Campo rotulo="Quanto há na sua conta agora" erro={erro && s === null ? 'Escreva o saldo que aparece no banco. Pode ser 0' : null}>{i => <Valor id={i} valor={saldo} mudar={setSaldo} menos={neg} />}</Campo>
    <Segmentos rotulo="Situação da conta" opcoes={[['pos', 'Tenho saldo'], ['neg', 'Estou negativo']] as const} valor={neg ? 'neg' : 'pos'} mudar={x => setNeg(x === 'neg')} />
    <Campo rotulo="Quanto cai de salário" erro={erro && !v ? 'Escreva o valor que chega na conta, já com os descontos' : null}>{i => <Valor id={i} valor={sal} mudar={setSal} />}</Campo>
    <Campo rotulo="Dia do pagamento" erro={erro && !quando ? 'Escreva um dia entre 1 e 31. Dia útil vai até 22' : null} nota={prox ? `O próximo cai em ${porExtenso(prox)}, ${diaDaSemana(prox)}.` : undefined}>{i => <Pagamento id={i} valor={q} mudar={setQ} />}</Campo>
    {eHoje && <div class="linha-campo"><span class="rotulo">O salário de hoje já está nesse saldo?</span><Segmentos rotulo="O salário de hoje já está nesse saldo?" opcoes={[['sim', 'Já está'], ['nao', 'Ainda não']] as const} valor={caiu} mudar={setCaiu} /></div>}
    {falhou && <p class="erro" role="alert">O iPhone não deixou salvar. Veja se há espaço livre em Ajustes, Geral, Armazenamento, e toque de novo.</p>}
    <div class="comeco-pe"><button class="principal" type="submit">Começar</button><div class="dois"><button type="button" class="simples" onClick={exemplo}>Ver um exemplo</button><button type="button" class="simples" onClick={() => setRest(true)}>Restaurar backup</button></div></div>
  </form>;
}
