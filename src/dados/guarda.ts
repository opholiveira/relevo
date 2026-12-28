/** Guarda tudo só neste aparelho, em IndexedDB. */
import { abrirDocumento, type Documento } from './documento';

// Abre e fecha a cada uso: o iOS derruba conexões de apps que ficaram em segundo plano.
function comBanco<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, erro) => {
    const a = indexedDB.open('relevo', 1);
    a.onupgradeneeded = () => { a.result.createObjectStore('dados'); };
    a.onerror = () => erro(a.error);
    a.onblocked = () => erro(new Error('banco ocupado'));
    a.onsuccess = () => {
      const db = a.result;
      try {
        const t = db.transaction('dados', modo, { durability: 'strict' }), r = f(t.objectStore('dados'));
        // Só conta como salvo quando a transação inteira termina.
        t.oncomplete = () => { db.close(); ok(r.result); };
        t.onerror = t.onabort = () => { db.close(); erro(t.error ?? r.error); };
      } catch (e) { db.close(); erro(e); }
    };
  });
}

export async function ler(): Promise<Documento | null> {
  const x = await comBanco('readonly', s => s.get('atual'));
  if (x === undefined) return null;
  const d = abrirDocumento(x);
  // Antes de gravar em um formato novo, guarda uma cópia do antigo.
  if ((x as Documento).versao !== d.versao) { await comBanco('readwrite', s => s.put(x, `versao-${(x as Documento).versao}`)); await gravar(d); }
  return d;
}
export const gravar = (d: Documento) => comBanco('readwrite', s => s.put(d, 'atual'));
/** A trava fica fora do documento: não vai para o backup nem é restaurada em outro aparelho. */
export const lerTrava = () => comBanco('readonly', s => s.get('trava'));
export const gravarTrava = (t: unknown) => comBanco('readwrite', s => t === null ? s.delete('trava') as IDBRequest<any> : s.put(t, 'trava'));
export const apagar = () => comBanco('readwrite', s => s.clear());

/** Pede ao navegador para não apagar os dados sozinho. null: o aparelho não informa. */
export async function protegido(pedir = false): Promise<boolean | null> {
  try { return (await navigator.storage.persisted()) || (pedir && await navigator.storage.persist()); } catch { return null; }
}
