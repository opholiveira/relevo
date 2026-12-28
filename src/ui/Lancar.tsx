import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { paraIso, deIso, type Dia } from '../regras/datas';
import type { Cartao } from '../regras/fatura';
import { brl } from '../regras/dinheiro';
import { quando } from '../regras/frases';
import { interpretar, type Aprendido, type Lido } from '../regras/interpretar';
import type { Novo } from './App';
import { Categorias, Vezes } from './campos';
import { Icone } from './icones';

// Tocar em uma opção não pode fechar o teclado.
const firme = (ev: Event) => ev.preventDefault();

const Ficha = ({ aberta, tocar, rotulo, children }: { aberta: boolean; tocar: () => void; rotulo: string; children: ComponentChildren }) => (
  <button type="button" aria-expanded={aberta} class={aberta ? 'on' : ''} aria-label={rotulo} onPointerDown={firme} onClick={tocar}>{children}</button>
);

export function Lancar({ hoje, aprendido, cartoes, salvar }: { hoje: Dia; aprendido: Aprendido; cartoes: Cartao[]; salvar: (l: Novo) => Promise<boolean> }) {
  const [texto, setTexto] = useState(''), [aviso, setAviso] = useState(false), [mao, setMao] = useState<Partial<Lido>>({}), [abre, setAbre] = useState<'cat' | 'dia' | 'vezes' | null>(null);
  const campo = useRef<HTMLInputElement>(null), ocupado = useRef(false);
  const cru = interpretar(texto, hoje, aprendido, cartoes), lido = cru && { ...cru, ...mao };
  // Entrada com data futura ainda não chegou; compra à vista não tem parcela.
  if (lido?.tipo === 'extra' && lido.dia > hoje) lido.previsto = true;
  if (lido && lido.via === 'conta') lido.vezes = 1;
  const corrige = (x: Partial<Lido>) => { setMao({ ...mao, ...x }); setAbre(null); };
  const troca = (q: typeof abre) => setAbre(abre === q ? null : q);
  const limpa = () => { setTexto(''); setMao({}); setAbre(null); setAviso(false); };
  // Cada toque passa para a próxima forma de pagar: débito, depois cada cartão.
  const ondeEsta = lido?.via === 'cartao' ? Math.max(0, cartoes.findIndex(c => c.id === lido.cartao)) : -1, pago = ondeEsta < 0 ? 'Débito' : cartoes.length > 1 ? cartoes[ondeEsta].nome : 'Cartão';
  const troca1 = () => ondeEsta + 1 < Math.max(1, cartoes.length) ? corrige({ via: 'cartao', cartao: cartoes[ondeEsta + 1]?.id }) : corrige({ via: 'conta', cartao: undefined });
  const envia = async (ev: Event) => {
    ev.preventDefault();
    if (!lido) { if (texto.trim()) setAviso(true); campo.current?.focus(); return; }
    if (ocupado.current) return;
    ocupado.current = true;
    if (await salvar({ ...lido, antes: { cat: cru!.cat, via: cru!.via } })) { limpa(); campo.current?.blur(); }
    ocupado.current = false;
  };
  const valor = () => {
    const i = campo.current!, m = [...texto.matchAll(/\S+/g)].find(x => interpretar(x[0], hoje)?.centavos === cru?.centavos);
    i.focus(); if (m) i.setSelectionRange(m.index, m.index + m[0].length);
  };
  return <form class="lancar" onSubmit={envia}>
    {(lido || aviso) && texto && <div class="entendi">{lido ? <>
      {abre === 'cat' && <Categorias valor={lido.cat} mudar={cat => corrige({ cat })} />}
      {abre === 'vezes' && <><Vezes valor={lido.vezes} mudar={vezes => corrige({ vezes })} />{lido.vezes > 1 && <p class="cada">{lido.vezes} parcelas de R$ {brl(Math.floor(lido.centavos / lido.vezes))}</p>}</>}
      {abre === 'dia' && <div class="opcoes" role="group" aria-label="Data">{(lido.previsto && lido.tipo === 'extra' ? [hoje + 1, hoje + 7, hoje + 30] : [hoje, hoje - 1, hoje - 2]).map((d, i) => <button type="button" key={d} class={d === lido.dia ? 'on' : ''} aria-pressed={d === lido.dia} onPointerDown={firme} onClick={() => corrige({ dia: d })}>{lido.previsto && i ? `Em ${d - hoje} dias` : quando(d, hoje).replace(/^./, c => c.toUpperCase())}</button>)}
        <label class="outro-dia">Outro dia<input type="date" value={paraIso(lido.dia)} onChange={ev => { const d = deIso(ev.currentTarget.value); if (d !== null) corrige({ dia: d }); }} /></label></div>}
      <div class="fichas" role="group" aria-label="Como entendi. Toque para corrigir">
        <button type="button" onPointerDown={firme} onClick={valor} aria-label={`Valor, R$ ${brl(lido.centavos)}. Corrigir`}><b>{lido.tipo === 'extra' ? '+' : ''}R$ {brl(lido.centavos)}</b></button>
        {lido.tipo === 'extra' ? <button type="button" onPointerDown={firme} onClick={() => corrige(lido.previsto ? { previsto: false, dia: Math.min(lido.dia, hoje) } : { previsto: true })}>{lido.previsto ? 'A receber' : 'Já recebi'}</button> : <>
          <Ficha aberta={abre === 'cat'} tocar={() => troca('cat')} rotulo={`Categoria, ${lido.cat}. Corrigir`}>{lido.cat}</Ficha>
          <button type="button" onPointerDown={firme} onClick={troca1} aria-label={`${pago}. Trocar`}>{pago}</button></>}
        <Ficha aberta={abre === 'dia'} tocar={() => troca('dia')} rotulo={`Data, ${quando(lido.dia, hoje)}. Corrigir`}><span class="maiuscula">{quando(lido.dia, hoje)}</span></Ficha>
        {lido.via === 'cartao' && <Ficha aberta={abre === 'vezes'} tocar={() => troca('vezes')} rotulo={`Parcelas, ${lido.vezes > 1 ? `${lido.vezes} de R$ ${brl(Math.floor(lido.centavos / lido.vezes))}` : 'à vista'}. Corrigir`}>{lido.vezes > 1 ? `${lido.vezes}x` : 'À vista'}</Ficha>}
      </div></> : <p role="alert">Falta o valor. Escreva, por exemplo, mercado 80</p>}</div>}
    <div class="campo"><input ref={campo} value={texto} onInput={ev => { setTexto(ev.currentTarget.value); setAviso(false); if (!ev.currentTarget.value) { setMao({}); setAbre(null); } }}
      placeholder="mercado 80 débito" aria-label="Lançar gasto ou entrada" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck={false} maxLength={80} />
      <button type="submit" aria-label={lido?.tipo === 'extra' ? 'Salvar entrada' : 'Salvar gasto'} onPointerDown={firme}><Icone n="enviar" s={20} /></button></div>
  </form>;
}
