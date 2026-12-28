/** Bloqueio na abertura. Usa o Face ID pelo próprio iPhone, sem servidor. Os dados não são criptografados por ele. */
export interface DadosDaTrava { credencial: string; sal: string; codigo: string }
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)));
const de = (t: string) => Uint8Array.from(atob(t), c => c.charCodeAt(0));
export const CODIGO_MINIMO = 6;

async function resumir(codigo: string, sal: Uint8Array<ArrayBuffer>) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(codigo.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 600_000 }, k, 256));
}
export async function podeUsar() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
export async function criarTrava(codigo: string): Promise<DadosDaTrava> {
  const c = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Relevo', id: location.hostname }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Relevo', displayName: 'Relevo' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
  } }) as PublicKeyCredential | null;
  if (!c) throw new Error('sem credencial');
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return { credencial: b64(c.rawId), sal: b64(sal), codigo: await resumir(codigo, sal) };
}
export async function abrirComRosto(t: DadosDaTrava): Promise<boolean> {
  const r = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname, userVerification: 'required', timeout: 60000,
    allowCredentials: [{ type: 'public-key', id: de(t.credencial), transports: ['internal'] }] } }) as PublicKeyCredential | null;
  // Depois dos 32 bytes que identificam o site vem um byte de sinais. O terceiro diz se a pessoa foi verificada.
  return !!r && !!(new Uint8Array((r.response as AuthenticatorAssertionResponse).authenticatorData)[32] & 4);
}
export const abrirComCodigo = async (t: DadosDaTrava, codigo: string) => await resumir(codigo, de(t.sal)) === t.codigo;
