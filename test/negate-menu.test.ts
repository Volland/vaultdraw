// The editor's relation menu and edge writing, with a stand-in for VS Code and the real `tg`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { TgCliProvider, type Run } from '../src/graph/provider.ts'

const newer = (() => { try { execFileSync('tg', ['help', 'unlink'], { stdio: 'ignore' }); return true } catch { return false } })()

// Each menu takes the next answer: the label it must offer, chosen as a user would.
const STUB = `
export const answers = [], menus = []
export const window = {
  showQuickPick: async (items, options) => { menus.push({ items, title: options.title }); const want = answers.shift(); if (want && !items.includes(want)) throw new Error('not offered: ' + want); return want },
  showInputBox: async () => answers.shift(),
  showInformationMessage: async () => answers.shift(),
  showWarningMessage: async message => { throw new Error(message) },
}
export const workspace = { textDocuments: [], getConfiguration: () => ({ get: (_, d) => d }), fs: { stat: async uri => (await import('node:fs')).statSync(uri.fsPath) }, findFiles: async () => [] }
export const Uri = { file: fsPath => ({ fsPath, path: fsPath }) }
export class RelativePattern {}
export const commands = {}, env = {}, ViewColumn = {}
`

async function editor() {
  const out = mkdtempSync(join(tmpdir(), 'vaultdraw-menu-'))
  writeFileSync(join(out, 'vscode.mjs'), STUB)
  await build({
    stdin: { contents: `export * from './src/editor/graph.ts'; export { answers, menus } from 'vscode'`, resolveDir: process.cwd(), loader: 'ts' },
    outfile: join(out, 'editor.mjs'), bundle: true, platform: 'node', format: 'esm', alias: { vscode: join(out, 'vscode.mjs') },
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  })
  return import(pathToFileURL(join(out, 'editor.mjs')).href)
}

// @tg: verifies:: [[requirements#Negated edges]] {level: integration}
test('negate a relation from the menu and write it into a code comment, then remove it', { skip: !newer }, async () => {
  const { pickRelation, changeEdge, nodeId, answers, menus } = await editor()
  const root = mkdtempSync(join(tmpdir(), 'vaultdraw-'))
  cpSync(new URL('../Types', import.meta.url), join(root, 'Types'), { recursive: true })
  mkdirSync(join(root, 'tg.md'))
  mkdirSync(join(root, 'src'))
  const code = 'export class App {\n  listen() {}\n}\n'
  writeFileSync(join(root, 'src/server.ts'), code)
  writeFileSync(join(root, 'tg.md/tg.md'), '# Index\n\nIndex.\n\n- [[req]] — requirements\n')
  writeFileSync(join(root, 'tg.md/req.md'), '---\ntype: Requirement\n---\n# Req\n\nNeeds.\n\n## Listen\n\nListens.\n')
  const run: Run = args => new Promise(resolve => execFile('tg', args, { cwd: root },
    (error, stdout, stderr) => resolve({ code: error ? Number(error.code) : 0, stdout, stderr })))
  const project = { graph: new TgCliProvider(run), root, drawing: join(root, 'tg.md/a.excalidraw.md') }
  const source = '[[src/server.ts#App#listen]]', target = '[[req#Listen]]'
  const from = await nodeId(source, project), to = await nodeId(target, project)

  answers.push('$(remove) Negate a relation…', 'implements')
  const relation = await pickRelation(source, target, from, to, project)
  assert.deepEqual(relation, { type: 'implements', negative: true })
  assert.match(menus.at(-1).title, /^Negated relation/)
  assert.ok(!menus.at(-1).items.includes('$(remove) Negate a relation…'))

  const ref = { source, target, ...relation }
  answers.push('Write edge')
  assert.equal(await changeEdge('link', ref, project, true), true)
  assert.match(readFileSync(join(root, 'src/server.ts'), 'utf8'), /\/\/ @tg: -implements:: /)
  assert.ok((await project.graph.edges()).some(e => e.type === 'implements' && e.negative))

  answers.push('Remove edge')
  assert.equal(await changeEdge('unlink', ref, project, true), true)
  assert.equal(readFileSync(join(root, 'src/server.ts'), 'utf8'), code)
})
