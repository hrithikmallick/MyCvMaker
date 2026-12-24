import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { outDir: 'build', license: { fileName: 'third-party-licenses.md' } },
})
