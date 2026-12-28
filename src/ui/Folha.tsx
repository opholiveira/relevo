import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Icone } from './icones';

interface Props { titulo: string; fechar: () => void; rotulo?: string; children: ComponentChildren; /** Botão principal, ao lado de fechar. */ acao?: { texto: string; fazer: () => void; ocupado?: boolean } }

/** Tela cheia. Fecha embaixo, ao alcance do polegar. */
export function Folha({ titulo, fechar, rotulo = 'Fechar', children, acao }: Props) {
  const ref = useRef<HTMLDivElement>(null), sair = useRef(fechar); sair.current = fechar;
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    if (!ref.current?.contains(antes)) ref.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && sair.current();
    addEventListener('keydown', tecla);
    return () => { removeEventListener('keydown', tecla); antes?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div class="folha" role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={ref}>
      <form class="folha-form" noValidate onSubmit={e => { e.preventDefault(); if (!acao?.ocupado) acao?.fazer(); }}>
        <div class="folha-rola"><h2>{titulo}</h2>{children}</div>
        <div class="folha-pe"><button type="button" class="fecha" onClick={fechar}>{!acao && <Icone n={rotulo === 'Voltar' ? 'antes' : 'fechar'} s={20} />}{acao && rotulo === 'Fechar' ? 'Cancelar' : rotulo}</button>
          {acao && <button type="submit" class="principal" disabled={acao.ocupado}>{acao.texto}</button>}</div>
      </form>
    </div>
  );
}

export interface Linha { nome: string; nota?: string; valor?: string; tocar?: () => void }
export const Linhas = ({ itens }: { itens: Linha[] }) => (
  <ul class="linhas">{itens.map((l, i) => { const c = <><p>{l.nome}{l.nota && <small>{l.nota}</small>}</p>{l.valor && <b>{l.valor}</b>}{l.tocar && <Icone n="depois" s={16} />}</>; return <li key={i}>{l.tocar ? <button type="button" onClick={l.tocar}>{c}</button> : c}</li>; })}</ul>
);
