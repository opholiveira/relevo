/** Backup com senha: AES-GCM de 256 bits, com chave tirada da senha por PBKDF2. Sem a senha, ninguém abre. */
import { abrirDocumento, DadosInvalidos, type Documento } from './documento';

export class SenhaErrada extends Error {}
export class NaoEhBackup extends Error {}
const VOLTAS = 600_000, SENHA_MINIMA = 8;
export { SENHA_MINIMA };

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = (t: string) => Uint8Array.from(atob(t), c => c.charCodeAt(0));

async function chave(senha: string, sal: Uint8Array<ArrayBuffer>, voltas: number) {
  // NFC: a mesma senha com acento pode chegar escrita de dois jeitos.
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: voltas }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function criarBackup(d: Documento, senha: string): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const claro = new TextEncoder().encode(JSON.stringify(d));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chave(senha, sal, VOLTAS), claro);
  return JSON.stringify({ app: 'relevo', backup: 1, voltas: VOLTAS, sal: b64(sal), iv: b64(iv), dados: b64(new Uint8Array(c)) });
}

export async function abrirBackup(texto: string, senha: string): Promise<Documento> {
  let j: any, sal, iv, dados;
  try {
    j = JSON.parse(texto);
    if (j.app !== 'relevo' || j.backup !== 1 || !(j.voltas >= 100_000 && j.voltas <= 5_000_000)) throw 0;
    sal = deB64(j.sal); iv = deB64(j.iv); dados = deB64(j.dados);
  } catch { throw new NaoEhBackup(); }
  let claro: ArrayBuffer;
  try { claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await chave(senha, sal, j.voltas), dados); } catch { throw new SenhaErrada(); }
  let d: unknown;
  try { d = JSON.parse(new TextDecoder().decode(claro)); } catch { throw new DadosInvalidos('conteúdo'); }
  return abrirDocumento(d);
}
