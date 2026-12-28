import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Documento } from '../dados/documento';
import type { Dia } from '../regras/datas';
import type { Estado } from '../regras/modelo';
import type { Trava } from './Trava';
import type { Lido } from '../regras/interpretar';

export type Tela =
  | { k: 'ajustes' } | { k: 'saldo' } | { k: 'lancamentos' } | { k: 'lancamento'; id: string }
  | { k: 'adicionar' } | { k: 'regra'; id?: string; mes?: Dia; tipo?: 'salario' | 'conta' } | { k: 'faturas'; id: string } | { k: 'acerto'; id: string; vence: Dia } | { k: 'andamento' }
  | { k: 'cartao'; id?: string; depois?: Lido; /** O que abrir depois de salvar. */ segue?: Tela } | { k: 'fechamento'; mes: Dia } | { k: 'backup' } | { k: 'restaurar' }
  | { k: 'importar' } | { k: 'guardar'; para?: string } | { k: 'reserva' } | { k: 'meta'; id?: string } | { k: 'investimento'; nome?: string } | { k: 'trava' };

export interface Acoes {
  doc: Documento; estado: Estado; hoje: Dia; exemplo: boolean; trava: Trava;
  /** Grava e só então mostra. Devolve se deu certo. Com recado, oferece desfazer. */
  muda: (f: (d: Documento) => Documento, recado?: string) => Promise<boolean>;
  /** Com troca, a folha nova entra no lugar da atual. */ abrir: (t: Tela, troca?: boolean) => void; voltar: () => void; sairDoExemplo: () => void; comecarDoZero: () => Promise<void>;
}
export const Contexto = createContext<Acoes>(null!);
export const useAcoes = () => useContext(Contexto);
export const novoId = () => crypto.randomUUID();
/** Um compromisso salvo pode ter vindo de uma compra, um extra ou uma regra. */
export const mudaCadastro = (f: (c: Documento['cadastro']) => Partial<Documento['cadastro']>) => (d: Documento): Documento => ({ ...d, cadastro: { ...d.cadastro, ...f(d.cadastro) } });
