import { build } from 'esbuild'
import { cp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'

const { version } = createRequire(import.meta.url)('mathjax-full/package.json')

await rm('dist', { recursive: true, force: true })
await build({
  entryPoints: ['src/editor/extension.ts'], outfile: 'dist/extension.cjs', external: ['vscode'],
  bundle: true, platform: 'node', format: 'cjs', target: 'node18', minify: true,
})
await build({
  entryPoints: ['src/webview/main.tsx'], outdir: 'dist/webview', bundle: true, splitting: true, platform: 'browser',
  format: 'esm', target: 'chrome114', minify: true, jsx: 'automatic', legalComments: 'linked',
  conditions: ['production'], // Without its version defined, MathJax reads package.json with require, which a browser does not have.
  define: { 'process.env.NODE_ENV': '"production"', 'process.env.IS_PREACT': '"false"', PACKAGE_VERSION: JSON.stringify(version) },
  loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file' },
})
// Fonts ship with the extension; the webview's content policy allows no other origin.
await cp('node_modules/@zsviczian/excalidraw/dist/prod/fonts', 'dist/webview/fonts', { recursive: true })
