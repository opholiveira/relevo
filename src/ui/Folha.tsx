import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icone } from './icones';

/** Tela cheia. Fecha embaixo, ao alcance do polegar. */
export function Folha({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fechar();
    addEventListener('keydown', tecla);
    return () => { removeEventListener('keydown', tecla); antes?.focus?.(); };
  }, []);
  return (
    <div class="folha" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={ref}>
      <div class="folha-rola"><h2>{titulo}</h2>{children}</div>
      <div class="folha-pe"><button class="fecha" onClick={fechar}><Icone n="fechar" s={20} />Fechar</button></div>
    </div>
  );
}

export const Linhas = ({ itens }: { itens: { nome: string; nota?: string; valor: string; tocar?: () => void }[] }) => (
  <ul class="linhas">{itens.map((l, i) => { const c = <><p>{l.nome}{l.nota && <small>{l.nota}</small>}</p><b>{l.valor}</b></>; return <li key={i}>{l.tocar ? <button onClick={l.tocar}>{c}</button> : c}</li>; })}</ul>
);
