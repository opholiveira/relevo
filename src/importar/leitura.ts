/** Lê extratos e faturas no próprio aparelho. O que não for entendido é avisado, nunca adivinhado. */
import { dia, partes, type Dia } from '../regras/datas';
import { lerValor } from '../regras/dinheiro';

export interface Linha {
  dia: Dia;
  /** Na conta: positivo entra, negativo sai. No cartão: negativo é compra, positivo é estorno ou pagamento. */
  centavos: number;
  /** Texto do banco, como veio. Não é guardado. */ bruto: string;
  /** Nome limpo, sem CPF, agência nem conta. */ nome: string;
  parcela?: [number, number];
}
export interface Arquivo {
  tipo: 'conta' | 'cartao'; formato: 'OFX' | 'CSV' | 'PDF'; linhas: Linha[];
  /** Linhas que o app não conseguiu ler. */ naoLidas: string[];
  /** Período do extrato, quando o arquivo diz. */ de?: Dia; ate?: Dia;
  /** Saldo que o banco declara no fim do dia. */ saldo?: { dia: Dia; centavos: number };
  /** Vencimento da fatura, quando o arquivo diz. */ vence?: Dia;
  /** Só no CSV: cabeçalho e colunas usadas. */ colunas?: { nomes: string[]; uso: Colunas };
}
export interface Colunas { dia: number; valor: number; desc: number; tipo: Arquivo['tipo'] }

export class NaoReconhecido extends Error {}
/** O arquivo é conhecido, mas a soma não confere ou uma linha está fora do formato. */
export class LeituraInsegura extends Error {}
/** CSV com colunas que o app não identificou. */
export class FaltamColunas extends Error { nomes: string[]; constructor(nomes: string[]) { super('colunas'); this.nomes = nomes; } }

const MES = 'JAN FEV MAR ABR MAI JUN JUL AGO SET OUT NOV DEZ'.split(' '), M = `(${MES.join('|')})`;
const numMes = (t: string) => MES.indexOf(t.toUpperCase()) + 1;
const valida = (a: number, m: number, d: number): Dia | null => { const x = dia(a, m, d), p = partes(x); return a >= 2000 && a < 2100 && p.m === m && p.d === d ? x : null; };
export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function lerData(t: string): Dia | null {
  const s = t.trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d\d)-(\d\d)(?!\d)/))) return valida(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d\d)(?!\d)/))) return valida(+m[3] + (m[3].length === 2 ? 2000 : 0), +m[2], +m[1]);
  return null;
}
/** Valor com sinal, com vírgula ou ponto nos centavos. */
export function lerNumero(t: string): number | null {
  const s = t.replace(/[\s\u00a0]|r\$/gi, ''), m = s.match(/^([-−+]?)([\d.,]+)$/);
  if (!m) return null;
  const v = lerValor(m[2]);
  return v === null ? null : /[-−]/.test(m[1]) ? 0 - v : v;
}

/* ---------- Nomes ---------- */
const MIUDAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
function bonito(t: string): string {
  const s = t.replace(/[•\d]{3}\.[•\d]{3}\.[•\d]{3}-[•\d]{2}/g, '').replace(/[•\d]{2}\.[•\d]{3}\.[•\d]{3}\/\d{4}-\d\d/g, '').replace(/\s+/g, ' ').replace(/^[\s\-|]+|[\s\-|]+$/g, '').slice(0, 60);
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s;
  return s.toLowerCase().split(' ').map((p, i) => i && MIUDAS.has(p) ? p : p.replace(/(^|[*/.'-])\p{L}/gu, l => l.toUpperCase())).join(' ');
}
const primeiro = (t: string) => bonito(t.split(/\s*\|\s*|\s+-\s+/).find(x => x.trim()) ?? '');
export function limpar(bruto: string): { nome: string; parcela?: [number, number] } {
  let s = bruto.replace(/[\s\u00a0]+/g, ' ').replace(/^•+ ?\d{4} /, '').replace(/ - NuPay\b/gi, '').trim(), m, parcela: [number, number] | undefined;
  if ((m = s.match(/\s*(?:-\s*)?parcela (\d{1,2})\/(\d{1,2})$/i) ?? s.match(/\s+(\d{1,2})\/(\d{1,2})$/)) && +m[1] >= 1 && +m[2] > 1 && +m[1] <= +m[2]) { parcela = [+m[1], +m[2]]; s = s.slice(0, m.index); }
  let nome: string;
  if ((m = s.match(/^transfer[êe]ncia (enviada|recebida)( pelo pix)?\s*(?:[-|]\s*)?(.*)$/i))) {
    const quem = primeiro(m[3]), foi = /enviada/i.test(m[1]);
    nome = `${m[2] ? 'Pix' : 'Transferência'} ${quem ? `${foi ? 'para' : 'de'} ${quem}` : foi ? 'enviado' : 'recebido'}`;
  } else if ((m = s.match(/^(?:compra no (?:d[ée]bito|cr[ée]dito)(?: via nupay)?|pagamento de boleto efetuado|pagamento efetuado)\s*(?:[-|]\s*)?(.+)$/i))) nome = primeiro(m[1]);
  else if ((m = s.match(/^(estorno|reembolso)\s*(?:[-|]\s*|de\s+)?["“]?(.*?)["”]?$/i)) && m[2]) nome = `Estorno de ${limpar(m[2]).nome}`;
  else nome = bonito(s);
  return { nome: (nome || 'Sem descrição').slice(0, 60), ...(parcela ? { parcela } : {}) };
}
const linha = (d: Dia, centavos: number, bruto: string): Linha => ({ dia: d, centavos, bruto, ...limpar(bruto) });

/** O que o texto do banco diz que a linha é. */
export type Especie = 'fatura' | 'guardar' | 'estorno' | 'recebido' | 'rotativo' | null;
export function especie(l: Linha, tipo: Arquivo['tipo']): Especie {
  const t = semAcento(l.bruto).trim();
  if (tipo === 'cartao') return /^(saldo (restante|em rotativo|em atraso)|credito de (rotativo|atraso)|encerramento de divida)/.test(t) ? 'rotativo' : l.centavos > 0 ? /^pagamento\b/.test(t) ? 'recebido' : 'estorno' : null;
  if (/^(estorno|reembolso)\b/.test(t)) return 'estorno';
  if (l.centavos < 0 && /^pagamento (de|da) fatura\b|\bfatura\b.*\bcartao\b|^pagamento (de |do )?cartao de credito/.test(t)) return 'fatura';
  return /^(aplicacao|resgate)\b|\bdinheiro (guardado|resgatado|retirado)\b|\bcaixinha\b/.test(t) ? 'guardar' : null;
}

/* ---------- Nome do arquivo ---------- */
/** Nubank_2026-12-17.csv traz o vencimento; NU_123_01DEZ2026_31DEZ2026.ofx traz o período. */
export function doNome(nome: string): Pick<Arquivo, 'de' | 'ate' | 'vence'> {
  const p = nome.match(new RegExp(`(\\d\\d)${M}(\\d{4})_(\\d\\d)${M}(\\d{4})`, 'i'));
  if (p) { const de = valida(+p[3], numMes(p[2]), +p[1]), ate = valida(+p[6], numMes(p[5]), +p[4]); if (de !== null && ate !== null && ate >= de) return { de, ate }; }
  const v = nome.match(/nubank[_ -](\d{4}-\d\d-\d\d)/i), d = v && lerData(v[1]);
  return d ? { vence: d } : {};
}

/** Bancos antigos usam outra tabela de letras. */
export function decodificar(b: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); }
}

/* ---------- OFX ---------- */
const desfaz = (t: string) => t.replace(/&(amp|lt|gt|quot|apos|#39|nbsp);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: ' ' })[e as string]!);
const campo = (t: string, n: string) => { const m = t.match(new RegExp(`<${n}>([^<\\r\\n]*)`, 'i')); return m ? desfaz(m[1]).trim() : ''; };
const dataOfx = (t: string) => { const m = t.match(/^(\d{4})(\d\d)(\d\d)/); return m ? valida(+m[1], +m[2], +m[3]) : null; };
export function lerOfx(texto: string, nome = ''): Arquivo {
  if (!/<OFX>/i.test(texto)) throw new NaoReconhecido();
  const tipo = /<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(texto) ? 'cartao' : 'conta', linhas: Linha[] = [], naoLidas: string[] = [];
  for (const b of texto.split(/<STMTTRN>/i).slice(1)) {
    const t = b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0], d = dataOfx(campo(t, 'DTPOSTED')), v = lerNumero(campo(t, 'TRNAMT')), desc = campo(t, 'MEMO') || campo(t, 'NAME');
    if (d === null || v === null) naoLidas.push(desc || 'Linha sem descrição'); else if (v) linhas.push(linha(d, v, desc));
  }
  const sb = texto.split(/<LEDGERBAL>/i)[1], sv = sb ? lerNumero(campo(sb, 'BALAMT')) : null, sd = sb ? dataOfx(campo(sb, 'DTASOF')) : null, de = dataOfx(campo(texto, 'DTSTART')), ate = dataOfx(campo(texto, 'DTEND'));
  return { tipo, formato: 'OFX', linhas, naoLidas, ...(de !== null && ate !== null && ate >= de ? { de, ate } : {}), ...doNome(nome), ...(tipo === 'conta' && sv !== null && sd !== null ? { saldo: { dia: sd, centavos: sv } } : {}) };
}

/* ---------- CSV ---------- */
export function tabela(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, ''), topo = t.split(/\r?\n/).slice(0, 15).join('\n');
  const sep = [';', '\t', ','].map(s => [s, topo.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const r: string[][] = [[]]; let c = '', aspas = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (aspas) { if (x !== '"') c += x; else if (t[i + 1] === '"') { c += '"'; i++; } else aspas = false; }
    else if (x === '"' && !c.trim()) { aspas = true; c = ''; }
    else if (x === sep) { r[r.length - 1].push(c.trim()); c = ''; }
    else if (x === '\n') { r[r.length - 1].push(c.trim()); c = ''; r.push([]); }
    else if (x !== '\r') c += x;
  }
  r[r.length - 1].push(c.trim());
  return r.filter(l => l.some(Boolean));
}
const NOMES = { dia: /^(data|date|dt)\b/, valor: /^(valor|amount|value|quantia)\b/, desc: /^(descricao|title|historico|lancamento|estabelecimento|detalhes?|description|memo)\b/ };
export const chaveDasColunas = (nomes: string[]) => nomes.map(semAcento).join('|');
export function lerCsv(texto: string, nome = '', salvas: Record<string, Colunas> = {}, uso?: Colunas): Arquivo {
  const t = tabela(texto), acha = (l: string[], r: RegExp) => l.findIndex(x => r.test(semAcento(x)));
  if (t.length < 2 || !t.some(l => l.length >= 3)) throw new NaoReconhecido();
  let i = t.slice(0, 15).findIndex(l => salvas[chaveDasColunas(l)] || (Object.values(NOMES).every(r => acha(l, r) >= 0)));
  if (i < 0) i = t.findIndex(l => l.length >= 3);
  const cab = t[i], ing = cab.some(x => /^title$/i.test(x)) && cab.some(x => /^amount$/i.test(x)), melhor = acha(cab, /^(descricao|title|description)\b/);
  const u = uso ?? salvas[chaveDasColunas(cab)] ?? { dia: acha(cab, NOMES.dia), valor: acha(cab, NOMES.valor), desc: melhor >= 0 ? melhor : acha(cab, NOMES.desc), tipo: ing ? 'cartao' as const : 'conta' as const };
  if (u.dia < 0 || u.valor < 0 || u.desc < 0) throw new FaltamColunas(cab);
  const linhas: Linha[] = [], naoLidas: string[] = [], corpo = t.slice(i + 1);
  // Na fatura, a compra vem positiva em uns bancos e negativa em outros. O sinal da maioria é o das compras.
  const vs = corpo.map(l => lerNumero(l[u.valor] ?? '') ?? 0), vira = u.tipo === 'cartao' && vs.filter(v => v > 0).length >= vs.filter(v => v < 0).length;
  for (const l of corpo) {
    const d = lerData(l[u.dia] ?? ''), v = lerNumero(l[u.valor] ?? '');
    if (d === null || v === null) naoLidas.push(l.filter(Boolean).join(', ').slice(0, 90)); else if (v) linhas.push(linha(d, vira ? 0 - v : v, l[u.desc] ?? ''));
  }
  // Nenhuma linha lida quer dizer coluna errada, não arquivo vazio.
  if (!linhas.length && naoLidas.length) throw new FaltamColunas(cab);
  return { tipo: u.tipo, formato: 'CSV', linhas, naoLidas, colunas: { nomes: cab, uso: u }, ...doNome(nome) };
}

/* ---------- PDF do Nubank ---------- */
const N = String.raw`\d{1,3}(?:\.\d{3})*,\d{2}`, V = String.raw`([-+]?) ?(?:R\$ ?)?([-]?)(${N})`;
const cent = (a: string, b: string, n: string) => (a === '-' || b === '-' ? -1 : 1) * lerValor(n)!;
const COBRADO = /^(total de compras|outros lancamentos|juros|iof|multa|encargos|estorno de juros|parcelamento)/;
export function lerPdf(texto: string[]): Arquivo {
  const ls = texto.map(l => l.replace(/[\u2212\u2013]/g, '-').replace(/[\s\u00a0]+/g, ' ').trim()).filter(Boolean), tudo = ls.join('\n');
  const f = tudo.match(new RegExp(`FATURA (\\d\\d) ${M} (\\d{4})`)) ?? tudo.match(new RegExp(`Data de vencimento:? (\\d\\d) ${M} (\\d{4})`));
  if (f && /TRANSAÇÕES/.test(tudo)) return lerFatura(ls, valida(+f[3], numMes(f[2]), +f[1]));
  if (/Total de entradas/i.test(tudo) && /Movimentações/i.test(tudo)) return lerExtrato(ls);
  throw new NaoReconhecido();
}
function lerFatura(ls: string[], vence: Dia | null): Arquivo {
  if (vence === null) throw new LeituraInsegura();
  const p = partes(vence), linhas: Linha[] = [], item = new RegExp(`^(\\d\\d) ${M} (.+?) ${V}$`), parece = new RegExp(`^\\d\\d ${M} `);
  const r = ls.findIndex(l => /^RESUMO DA FATURA/.test(l)), i0 = ls.findIndex(l => /^TRANSAÇÕES/.test(l));
  let cobrado: number | null = null;
  for (const l of ls.slice(r + 1, i0 > r ? i0 : undefined)) {
    if (r < 0 || /^(total a pagar|pagamento minimo|proximas faturas)/.test(semAcento(l))) break;
    const m = l.match(new RegExp(`^(.+?) ${V}$`));
    if (m && COBRADO.test(semAcento(m[1]))) cobrado = (cobrado ?? 0) + cent(m[2], m[3], m[4]);
  }
  for (const l of ls.slice(i0 + 1)) {
    if (/^Em cumprimento à regulação/.test(l)) break;
    const m = l.match(item);
    if (!m) { if (parece.test(l) && !/^\d\d \S+ (a|A) \d\d/.test(l)) throw new LeituraInsegura(); continue; }
    const mes = numMes(m[2]), d = valida(mes <= p.m ? p.a : p.a - 1, mes, +m[1]), v = cent(m[4], m[5], m[6]);
    if (d === null || d > vence) throw new LeituraInsegura();
    if (v) linhas.push(linha(d, 0 - v, m[3]));
  }
  const soma = linhas.filter(l => !['recebido', 'rotativo'].includes(especie(l, 'cartao') ?? '')).reduce((s, l) => s - l.centavos, 0);
  // Só vale se a soma das linhas bate com o total que a própria fatura declara.
  if (cobrado === null || soma !== cobrado) throw new LeituraInsegura();
  return { tipo: 'cartao', formato: 'PDF', linhas, naoLidas: [], vence };
}
function lerExtrato(ls: string[]): Arquivo {
  const linhas: Linha[] = [], diaRe = new RegExp(`^(\\d\\d) ${M} (\\d{4})(?: (.*))?$`), tot = new RegExp(`^Total de (entradas|saídas) ${V}$`, 'i'), item = new RegExp(`^(.+?) ${V}$`);
  let d: Dia | null = null, sinal = 0, falta = 0;
  const fecha = () => { if (falta) throw new LeituraInsegura(); };
  for (const bruta of ls) {
    let l = bruta; const q = l.match(diaRe);
    if (q) { fecha(); d = valida(+q[3], numMes(q[2]), +q[1]); if (d === null) throw new LeituraInsegura(); sinal = 0; l = q[4] ?? ''; }
    if (d === null || !l || /^saldo/i.test(l)) continue;
    const t = l.match(tot);
    if (t) { fecha(); sinal = /entradas/i.test(t[1]) ? 1 : -1; falta = lerValor(t[4])!; continue; }
    const m = l.match(item);
    // Linhas sem valor são a continuação do nome: banco, agência e conta.
    if (!m || !sinal || !falta) continue;
    const v = lerValor(m[4])!;
    if (v > falta) throw new LeituraInsegura();
    falta -= v; if (v) linhas.push(linha(d, sinal * v, m[1]));
  }
  fecha();
  if (!linhas.length) throw new LeituraInsegura();
  return { tipo: 'conta', formato: 'PDF', linhas, naoLidas: [] };
}

/** Vencimento mais provável de uma fatura que não diz qual é: a das compras mais recentes. */
export const ultimaCompra = (a: Arquivo): Dia | null => a.linhas.filter(l => l.centavos < 0).reduce<Dia | null>((m, l) => m === null || l.dia > m ? l.dia : m, null);
export const mesmoMes = (a: Dia, b: Dia) => partes(a).a === partes(b).a && partes(a).m === partes(b).m;
