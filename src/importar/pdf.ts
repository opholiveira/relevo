/** O leitor de PDF só é carregado quando alguém escolhe um PDF. */
import caminho from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export class PedeSenha extends Error {}
/** Junta os pedaços de texto que estão na mesma altura da página, da esquerda para a direita. */
export async function linhasDoPdf(dados: Uint8Array, senha?: string): Promise<string[]> {
  const pdf = await import('pdfjs-dist/build/pdf.min.mjs') as typeof import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = caminho;
  const tarefa = pdf.getDocument({ data: dados, password: senha, disableFontFace: true, useSystemFonts: true });
  try {
    const doc = await tarefa.promise, linhas: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent(), alturas: { y: number; p: { x: number; fim: number; t: string }[] }[] = [];
      for (const i of items) {
        if (!('str' in i) || !i.str.trim()) continue;
        const x = i.transform[4], y = i.transform[5], q = alturas.find(a => Math.abs(a.y - y) < 3), p = { x, fim: x + i.width, t: i.str };
        if (q) q.p.push(p); else alturas.push({ y, p: [p] });
      }
      for (const a of alturas.sort((a, b) => b.y - a.y)) linhas.push(a.p.sort((p, q) => p.x - q.x).reduce((s, p, i, t) => s + (i && p.x - t[i - 1].fim > .8 ? ' ' : '') + p.t, ''));
    }
    return linhas;
  } catch (e) { if ((e as Error).name === 'PasswordException') throw new PedeSenha(); throw e; } finally { tarefa.destroy(); }
}
