import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { cadastroFicticio } from '../demo/dados';
import { hojeLocal } from '../regras/datas';
import { brl } from '../regras/dinheiro';
import type { Lido } from '../regras/interpretar';
import { calcular } from '../regras/cadastro';
import { Agora } from './Agora';
import { Icone } from './icones';
import { Lancar } from './Lancar';
import { Painel } from './Painel';

export function App() {
  const [hoje, setHoje] = useState(hojeLocal), [aba, setAba] = useState<'agora' | 'painel'>('agora');
  const [novos, setNovos] = useState<(Lido & { id: string })[]>([]), [recado, setRecado] = useState<string | null>(null), relogio = useRef(0), n = useRef(0);
  // O app pode ficar aberto de um dia para o outro.
  useEffect(() => { const v = () => setHoje(hojeLocal()); document.addEventListener('visibilitychange', v); return () => document.removeEventListener('visibilitychange', v); }, []);
  const base = useMemo(() => cadastroFicticio(hoje), [hoje]);
  const estado = useMemo(() => calcular({
    ...base,
    compras: [...base.compras, ...novos.filter(l => l.tipo === 'gasto')],
    extras: [...base.extras, ...novos.filter(l => l.tipo === 'extra').map(l => ({ ...l, recebidoEm: l.dia }))],
  }, hoje), [base, novos, hoje]);
  const mostra = (t: string | null) => { clearTimeout(relogio.current); setRecado(t); if (t) relogio.current = window.setTimeout(() => setRecado(null), 6000); };
  const salvar = (l: Lido) => {
    setNovos(v => [...v, { ...l, id: `n${n.current++}` }]);
    mostra(`${l.tipo === 'extra' ? 'Entrada salva' : 'Gasto salvo'}: ${l.desc}, R$ ${brl(l.centavos)}`);
  };
  const desfazer = () => { setNovos(v => v.slice(0, -1)); mostra(null); };
  return <>
    <main>{aba === 'agora' ? <Agora key={hoje} e={estado} /> : <Painel key={hoje} e={estado} />}</main>
    <footer class="pe">
      {recado && <div class="recado" role="status"><span>{recado}</span><button onClick={desfazer}>Desfazer</button></div>}
      <Lancar hoje={hoje} salvar={salvar} />
      <nav aria-label="Telas">{([['agora', 'Agora'], ['painel', 'Painel']] as const).map(([k, t]) => <button key={k} class={aba === k ? 'on' : ''} aria-current={aba === k ? 'page' : undefined} onClick={() => setAba(k)}><Icone n={k} /><span>{t}</span></button>)}</nav>
      <p class="ficticio">Dados fictícios</p>
    </footer>
  </>;
}
