import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Bloco, Colunas, Disputa, LinhaDoMes } from '../graficos/fechamento';
import { Salario } from '../graficos/painel';
import { nomeDoMes, type Dia } from '../regras/datas';
import { brl } from '../regras/dinheiro';
import { cenas, fechamento, titulo } from '../regras/fechamento';
import { useAcoes } from './acoes';
import { Linhas } from './Folha';
import { Icone } from './icones';

/** O convite para ver o mês. Em Agora pode ser dispensado; no Painel fica sempre à mão. */
export function Oferta({ mes, dispensar }: { mes: Dia; dispensar?: boolean }) {
  const { abrir, muda } = useAcoes(), nome = nomeDoMes(mes);
  return <div class="oferta"><button class="oferta-v" onClick={() => abrir({ k: 'fechamento', mes })}><span>{dispensar ? <>{nome[0].toUpperCase() + nome.slice(1)} fechou. <b>Ver como foi</b></> : <b>Ver o fechamento de {nome}</b>}</span>{!dispensar && <Icone n="depois" s={18} />}</button>
    {dispensar && <button class="oferta-x" aria-label="Dispensar" onClick={() => muda(d => ({ ...d, fechado: mes }), 'O fechamento continua no Painel')}><Icone n="fechar" s={18} /></button>}</div>;
}

export function VerFechamento({ mes }: { mes: Dia }) {
  const { estado, doc, muda, voltar } = useAcoes(), f = useMemo(() => fechamento(estado, mes), [estado, mes]), cs = useMemo(() => cenas(f), [f]);
  const [i, setI] = useState(0), c = cs[i], ref = useRef<HTMLDivElement>(null), t = titulo(f, c), fim = i === cs.length - 1;
  useEffect(() => { if ((doc.fechado ?? -Infinity) < mes) muda(d => ({ ...d, fechado: Math.max(d.fechado ?? mes, mes) })); }, []);
  // Cada cena começa do alto, e o VoiceOver lê o título novo.
  useEffect(() => { ref.current?.querySelector('.cena-rola')?.scrollTo(0, 0); ref.current?.querySelector('h2')?.focus({ preventScroll: true }); }, [i]);
  return <div class="fechamento" role="dialog" aria-modal="true" aria-label={`Fechamento de ${f.m.nome}`} ref={ref}>
    <header><div class="tracos" aria-hidden="true">{cs.map((x, k) => <i key={x} class={k <= i ? 'on' : ''} />)}</div>
      <p>Fechamento de {f.m.nome}<span class="so-leitor">, parte {i + 1} de {cs.length}</span></p><button onClick={voltar} aria-label="Fechar"><Icone n="fechar" s={20} /></button></header>
    <div class="cena-rola"><div class={`cena ${c}`} key={c}><h2 tabIndex={-1}>{t}</h2>
      {c === 'saldo' && <LinhaDoMes f={f} />}
      {c === 'salario' && <div class="cena-m"><Salario m={f.m} antes={null} entrada ordem={1} alto={380} /></div>}
      {c === 'categorias' && <Disputa f={f} />}
      {c === 'dias' && <><Colunas f={f} /><Linhas itens={f.maiores.slice(0, 3).map(l => ({ nome: l.desc, nota: l.parcela ? `${l.cat}, parcela 1 de ${l.parcela[1]}` : l.cat, valor: brl(l.centavos) }))} /></>}
      {c === 'seguinte' && <Bloco f={f} />}
    </div></div>
    <div class="folha-pe">{i > 0 && <button class="fecha" onClick={() => setI(i - 1)}><Icone n="antes" s={20} />Voltar</button>}<button class="principal" onClick={() => fim ? voltar() : setI(i + 1)}>{fim ? 'Fechar' : 'Continuar'}</button></div>
  </div>;
}
