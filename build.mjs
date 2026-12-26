import { build } from 'esbuild'
import { cp, rm } from 'node:fs/promises'

await rm('dist', { recursive: true, force: true })
await build({
  entryPoints: ['src/editor/extension.ts'], outfile: 'dist/extension.cjs', external: ['vscode'],
  bundle: true, platform: 'node', format: 'cjs', target: 'node18', minify: true,
})
await build({
  entryPoints: ['src/webview/main.tsx'], outdir: 'dist/webview', bundle: true, splitting: true, platform: 'browser',
  format: 'esm', target: 'chrome114', minify: true, jsx: 'automatic', legalComments: 'linked',
  conditions: ['production'], define: { 'process.env.NODE_ENV': '"production"', 'process.env.IS_PREACT': '"false"' },
  loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file' },
})
// Fonts ship with the extension; the webview's content policy allows no other origin.
await cp('node_modules/@zsviczian/excalidraw/dist/prod/fonts', 'dist/webview/fonts', { recursive: true })
