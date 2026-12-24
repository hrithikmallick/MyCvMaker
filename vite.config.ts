import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// Emits sw.js with every built and public file, so the app and its import/export code work offline.
function serviceWorker(): Plugin {
  return {
    name: 'mycvmaker-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const publicFiles = readdirSync('public')
      // pdf.js LICENSE assets are never fetched, and their names end in "." which Windows drops on write.
      // cache.addAll fails as a whole on one missing file, so leave them out.
      const files = [...new Set(['index.html', ...Object.keys(bundle), ...publicFiles])].filter(name => !/(^|\/)LICENSE/.test(name))
      const hash = createHash('sha256').update(files.join('\n'))
      for (const name of publicFiles) hash.update(readFileSync(`public/${name}`))
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [serviceWorker()],
  build: { outDir: 'build', license: { fileName: 'third-party-licenses.md' } },
})
