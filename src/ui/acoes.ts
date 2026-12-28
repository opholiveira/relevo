import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Documento } from '../dados/documento';
import type { Dia } from '../regras/datas';
import type { Lido } from '../regras/interpretar';

export type Tela =
  | { k: 'ajustes' } | { k: 'saldo' } | { k: 'lancamentos' } | { k: 'lancamento'; id: string } | { k: 'pagamentos' }
  | { k: 'pagamento'; id?: string; mes?: Dia } | { k: 'cartao'; depois?: Lido } | { k: 'backup' } | { k: 'restaurar' };

export interface Acoes {
  doc: Documento; hoje: Dia; exemplo: boolean;
  /** Grava e só então mostra. Devolve se deu certo. Com recado, oferece desfazer. */
  muda: (f: (d: Documento) => Documento, recado?: string) => Promise<boolean>;
  abrir: (t: Tela) => void; voltar: () => void; sairDoExemplo: () => void; comecarDoZero: () => Promise<void>;
}
export const Contexto = createContext<Acoes>(null!);
export const useAcoes = () => useContext(Contexto);
export const novoId = () => crypto.randomUUID();
/** Um compromisso salvo pode ter vindo de uma compra, um extra ou uma regra. */
export const mudaCadastro = (f: (c: Documento['cadastro']) => Partial<Documento['cadastro']>) => (d: Documento): Documento => ({ ...d, cadastro: { ...d.cadastro, ...f(d.cadastro) } });
