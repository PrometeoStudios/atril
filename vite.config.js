import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 4000, rollupOptions: { output: {
    // Algunos servidores no sirven .mjs como JavaScript
    assetFileNames: a => (a.names?.[0] || '').endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]' } } },
  plugins: [{
    name: 'sw', apply: 'build',
    closeBundle() {
      const all = walk('dist').filter(f => !f.endsWith('sw.js')).sort();
      const h = createHash('sha256'); all.forEach(f => h.update(f).update(fs.readFileSync(f)));
      const list = all.map(f => './' + path.relative('dist', f).replaceAll('\\', '/'));
      fs.writeFileSync('dist/sw.js', fs.readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', 'atril-' + h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
    }
  }]
});
