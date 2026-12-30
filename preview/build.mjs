import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
const out = await build({
  stdin: { contents: `import '@fontsource-variable/overpass'; import '../app/globals.css'; import './main.tsx'`, resolveDir: 'preview' },
  bundle: true, write: false, outdir: 'out', format: 'iife', target: 'es2022', jsx: 'automatic', loader: { '.woff2': 'dataurl' }, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error',
})
const css = out.outputFiles.find(f => f.path.endsWith('.css')).text
const js = out.outputFiles.find(f => f.path.endsWith('.js')).text.replaceAll('</script', '<\\/script')
await writeFile('preview/index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>KS9 Home preview</title>
<meta name="claude:search" content="Clickable preview of a household planner app: a home overview, month calendar and to-do lists with categories, repeats and reminders before events. Dark blue, made for phones. Uses made-up data. Also a family calendar or chore list.">
<style>${css}
.previewbar { display: flex; align-items: center; justify-content: center; gap: 12px; background: #060b19; color: #fff; font-size: .875rem; font-weight: 600; padding: env(safe-area-inset-top) 16px 0 }
.previewnote { margin: 0; padding: 10px 16px 8px; text-align: center; background: #ffd23f; color: #14213d; font-weight: 600; font-size: .9375rem } .previewnote + .login { min-height: 70dvh }
.previewbar .link { color: var(--yellow) } .previewbar + .app main { padding-top: 20px }
</style></head><body><div id="root"></div><script>${js}</script></body></html>`)
