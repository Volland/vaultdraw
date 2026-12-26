import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TgCliProvider, type Run } from '../src/graph/provider.ts'
import { allowedRelations } from '../src/graph/model.ts'
import { sameTarget } from '../src/links/links.ts'

// VAULTDRAW_TG points the tests at another tg, such as a build of the Typed Graph repository.
const bin = process.env.VAULTDRAW_TG || 'tg'
const installed = (() => { try { execFileSync(bin, ['--version']); return true } catch { return false } })()
const newer = installed && (() => { try { execFileSync(bin, ['help', 'unlink'], { stdio: 'ignore' }); return true } catch { return false } })()

function project() {
  const root = mkdtempSync(join(tmpdir(), 'vaultdraw-'))
  cpSync(new URL('../Types', import.meta.url), join(root, 'Types'), { recursive: true })
  mkdirSync(join(root, 'tg.md'))
  writeFileSync(join(root, 'tg.md/tg.md'), '# Index\n\nIndex.\n\n- [[dec]] — decisions\n')
  writeFileSync(join(root, 'tg.md/dec.md'), '---\ntype: Decision\n---\n# Dec\n\nDecisions.\n\n## Short tokens\n\nShort.\n\n## Other one\n\nOther.\n')
  const run: Run = args => new Promise(resolve => execFile(bin, args, { cwd: root },
    (error, stdout, stderr) => resolve({ code: error ? Number(error.code) : 0, stdout, stderr })))
  return { root, tg: new TgCliProvider(run) }
}

// @tg: verifies:: [[requirements#Typed edges from arrows]] {level: integration}
test('locate, types, preview, write and read back an edge with the real tg', { skip: !installed }, async () => {
  const { root, tg } = project()
  const find = async (link: string) => (await tg.locate(link.slice(2, -2))).filter(s => sameTarget(link, s.id))
  const [from] = await find('[[dec#Short tokens]]'), [to] = await find('[[dec#Other one]]')
  assert.ok(from && to)
  assert.deepEqual(await tg.types(from.id), ['Section', 'Decision'])
  const offered = allowedRelations(await tg.edgeTypes(), ['Section', 'Decision'], ['Section', 'Decision'])
  assert.ok(offered.includes('motivated_by') && offered.includes('cites'), offered.join())

  const before = readFileSync(join(root, 'tg.md/dec.md'), 'utf8')
  const preview = await tg.link(from.id, 'motivated_by', to.id)
  assert.equal(readFileSync(join(root, 'tg.md/dec.md'), 'utf8'), before, 'a preview writes nothing')
  await tg.link(from.id, 'motivated_by', to.id, preview.files[0]!.base)

  const edges = await tg.edges()
  assert.ok(edges.some(e => e.type === 'motivated_by' && sameTarget('[[dec#Short tokens]]', e.source) && sameTarget('[[dec#Other one]]', e.target)))
  assert.deepEqual(await tg.findings(), [])
  assert.equal(await tg.supports('unlink'), newer)
})

// @tg: verifies:: [[requirements#Typed edges from arrows]] {level: integration}
test('write an edge from code and remove it again', { skip: !newer }, async () => {
  const { root, tg } = project()
  mkdirSync(join(root, 'src'))
  const code = 'export class App {\n  listen() {}\n}\n'
  writeFileSync(join(root, 'src/server.ts'), code)
  writeFileSync(join(root, 'tg.md/req.md'), '---\ntype: Requirement\n---\n# Req\n\nNeeds.\n\n## Listen\n\nListens.\n')
  writeFileSync(join(root, 'tg.md/tg.md'), '# Index\n\nIndex.\n\n- [[dec]] — decisions\n- [[req]] — requirements\n')
  const [to] = await tg.locate('req#Listen')
  const source = 'src/server.ts#App#listen'

  const preview = await tg.link(source, 'implements', to!.id)
  assert.deepEqual(preview.findings, [])
  await tg.link(source, 'implements', to!.id, preview.files[0]!.base)
  assert.match(readFileSync(join(root, 'src/server.ts'), 'utf8'), /@tg: implements::/)

  const removal = await tg.unlink(source, 'implements', to!.id)
  await tg.unlink(source, 'implements', to!.id, removal.files[0]!.base)
  assert.equal(readFileSync(join(root, 'src/server.ts'), 'utf8'), code)
})

// @tg: verifies:: [[requirements#Negated edges]] {level: integration}
test('write a negated edge, read its sign back and remove it', { skip: !newer }, async () => {
  const { root, tg } = project()
  const [from] = await tg.locate('dec#Short tokens'), [to] = await tg.locate('dec#Other one')
  const before = readFileSync(join(root, 'tg.md/dec.md'), 'utf8')

  const preview = await tg.link(from!.id, 'contradicts', to!.id, undefined, true)
  await tg.link(from!.id, 'contradicts', to!.id, preview.files[0]!.base, true)
  assert.match(readFileSync(join(root, 'tg.md/dec.md'), 'utf8'), /- -contradicts:: /)
  assert.ok((await tg.edges()).some(e => e.type === 'contradicts' && e.negative))
  const drawn = await tg.query('MATCH (a)-[r:contradicts]->(b) RETURN a, r, b')
  assert.deepEqual(drawn.edges.map(e => e.negative), [true])

  const removal = await tg.unlink(from!.id, 'contradicts', to!.id, undefined, true)
  await tg.unlink(from!.id, 'contradicts', to!.id, removal.files[0]!.base, true)
  assert.equal(readFileSync(join(root, 'tg.md/dec.md'), 'utf8').trim(), before.trim())
})
