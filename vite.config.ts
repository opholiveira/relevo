import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Gera o sw.js com a lista exata dos arquivos desta versão, para o app abrir sem internet. */
function offline(): Plugin {
  return {
    name: 'offline', apply: 'build',
    closeBundle() {
      const raiz = 'dist';
      const arquivos = readdirSync(raiz, { recursive: true, withFileTypes: true }).filter(f => f.isFile())
        .map(f => relative(raiz, join(f.parentPath, f.name))).filter(f => f !== 'sw.js' && !f.startsWith('abertura')).sort();
      const versao = createHash('sha256');
      for (const f of arquivos) versao.update(f).update(readFileSync(join(raiz, f)));
      const modelo = readFileSync('scripts/sw.js', 'utf8');
      writeFileSync(join(raiz, 'sw.js'), modelo.replace('__VERSAO__', versao.digest('hex').slice(0, 12)).replace('__ARQUIVOS__', JSON.stringify(['./', ...arquivos.filter(f => f !== 'index.html')])));
    },
  };
}

// O endereço não pode mudar depois da instalação: os dados do iPhone ficam presos a ele.
export default defineConfig({ base: '/relevo/', plugins: [offline()], build: { target: 'safari17', assetsInlineLimit: 0 } });
