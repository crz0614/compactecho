import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const bundle = await build({
  entryPoints: ['src/web/lookup.mjs'], bundle: true, write: false,
  minify: true, platform: 'browser', target: 'es2022'
})
const page = readFileSync('src/web/lookup.html', 'utf8')
mkdirSync('dist-cli', {recursive: true})
writeFileSync('dist-cli/lookup.html', page.replace('/* bundle */', () => bundle.outputFiles[0].text))
