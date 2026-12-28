import { useEffect, useRef, useState } from 'preact/hooks';
import { brl, dividir } from '../regras/dinheiro';
import { quando } from '../regras/frases';
import { somaMeses, type Dia } from '../regras/datas';
import { interpretar, type Lido } from '../regras/interpretar';
import type { Lancamento } from '../regras/modelo';
import { Icone } from './icones';

export function paraLancamentos(l: Lido, id: string): Lancamento[] {
  return dividir(l.centavos, l.vezes).map((centavos, k) => ({
    id: `${id}-${k}`, dia: somaMeses(l.dia, k), centavos, desc: l.desc, tipo: l.tipo, via: l.via, cat: l.cat,
    ...(l.vezes > 1 ? { parcela: [k + 1, l.vezes] as [number, number] } : {}),
  }));
}

export function Lancar({ hoje, salvar }: { hoje: Dia; salvar: (l: Lido) => void }) {
  const [texto, setTexto] = useState(''), [foco, setFoco] = useState(false), [aviso, setAviso] = useState(false);
  const campo = useRef<HTMLInputElement>(null), barra = useRef<HTMLFormElement>(null);
  const lido = interpretar(texto, hoje);
  // Mantém o campo acima do teclado do iOS.
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const ajusta = () => {
      const teclado = foco ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0;
      document.documentElement.style.setProperty('--teclado', `${teclado}px`);
      document.documentElement.classList.toggle('digitando', teclado > 120);
    };
    ajusta(); v.addEventListener('resize', ajusta); v.addEventListener('scroll', ajusta);
    return () => { v.removeEventListener('resize', ajusta); v.removeEventListener('scroll', ajusta); };
  }, [foco]);
  const envia = (ev: Event) => {
    ev.preventDefault();
    if (!lido) { if (texto.trim()) setAviso(true); campo.current?.focus(); return; }
    salvar(lido); setTexto(''); setAviso(false); campo.current?.blur();
  };
  return <form class="lancar" ref={barra} onSubmit={envia}>
    {(lido || aviso) && texto && <p class="entendi" role="status">{lido ? <>
      <b>{lido.tipo === 'extra' ? '+' : ''}R$ {brl(lido.centavos)}</b><span>{lido.tipo === 'extra' ? 'Entrada' : lido.cat}</span><span>{lido.via === 'cartao' ? 'Cartão' : 'Débito'}</span><span>{quando(lido.dia, hoje)}</span>{lido.vezes > 1 && <span>{lido.vezes}x de {brl(Math.floor(lido.centavos / lido.vezes))}</span>}
    </> : 'Falta o valor. Escreva, por exemplo, mercado 80'}</p>}
    <div class="campo"><input ref={campo} value={texto} onInput={ev => { setTexto(ev.currentTarget.value); setAviso(false); }} onFocus={() => setFoco(true)} onBlur={() => setFoco(false)}
      placeholder="mercado 80 débito" aria-label="Lançar gasto ou entrada" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck={false} maxLength={80} />
      <button type="submit" aria-label={lido?.tipo === 'extra' ? 'Salvar entrada' : 'Salvar gasto'} onPointerDown={ev => ev.preventDefault()}><Icone n="enviar" s={20} /></button></div>
  </form>;
}
