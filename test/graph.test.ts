import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TgCliProvider, NullProvider, type Run } from '../src/graph/provider.ts'
import { allowedRelations, arrowEnds, badges, edgeRefs, diffRefs } from '../src/graph/model.ts'

const fake = (replies: Record<string, { code: number; stdout: string }>, calls: string[][] = []): Run => async args => {
  calls.push(args)
  return { stderr: '', ...(replies[args[0]!] ?? { code: 2, stdout: '' }) }
}

test('exit code 1 is a normal result', async () => {
  const tg = new TgCliProvider(fake({
    check: { code: 1, stdout: JSON.stringify({ ok: false, findings: [{ file: 'tg.md/a.md', line: 3, target: 'x', message: 'broken' }] }) },
    drift: { code: 0, stdout: JSON.stringify({ findings: [{ severity: 'warning', source: 'src/a.ts#f', target: 'tg.md/a#A#B', message: 'stale' }] }) },
  }))
  assert.deepEqual((await tg.findings()).map(f => f.message), ['stale', 'broken'])
})

test('exit code 2 is an error', async () => {
  await assert.rejects(new TgCliProvider(fake({})).findings())
})

test('reads doc and code edges from cypher', async () => {
  const stdout = JSON.stringify({ rows: [
    [{ type: 'CodeSymbol', path: 'src/a.ts', symbol: 'App#f' }, 'implements', { path: 'tg.md/r#R#X' }],
    [{ path: 'tg.md/d#D#Y' }, 'motivated_by', { path: 'tg.md/d#D#Z' }],
  ] })
  assert.deepEqual(await new TgCliProvider(fake({ cypher: { code: 0, stdout } })).edges(), [
    { source: 'src/a.ts#App#f', type: 'implements', target: 'tg.md/r#R#X' },
    { source: 'tg.md/d#D#Y', type: 'motivated_by', target: 'tg.md/d#D#Z' },
  ])
})

test('link previews without --write and writes with the base', async () => {
  const calls: string[][] = []
  const stdout = JSON.stringify({ files: [{ path: 'tg.md/d.md', base: 'abc', diff: '+x' }], findings: [], noop: null })
  const tg = new TgCliProvider(fake({ link: { code: 0, stdout } }, calls))
  const preview = await tg.link('s', 'cites', 't')
  await tg.link('s', 'cites', 't', preview.files[0]!.base)
  assert.deepEqual(calls[0], ['link', 's', 'cites', 't', '--json=compact'])
  assert.deepEqual(calls[1], ['link', 's', 'cites', 't', '--json=compact', '--write', '--base', 'abc'])
})

test('refuses arguments that look like options', async () => {
  await assert.rejects(new TgCliProvider(fake({})).link('--dir=/x', 'cites', 't'))
})

test('the null provider offers nothing and never fails', async () => {
  const none = new NullProvider()
  assert.equal(none.available, false)
  assert.deepEqual(await none.findings(), [])
  assert.deepEqual(await none.edges(), [])
})

test('offers only relations that fit both ends', () => {
  const edgeTypes = [
    { type: 'implements', from: ['CodeSymbol'], to: ['Requirement'] },
    { type: 'motivated_by', from: ['Decision'], to: ['Decision', 'Concept'] },
    // tg writes `null` for an end that takes any type.
    { type: 'cites', from: null, to: null },
    { type: 'defines', from: ['Concept'], to: null },
  ]
  assert.deepEqual(allowedRelations(edgeTypes, ['Decision'], ['Decision']), ['motivated_by', 'cites'])
  assert.deepEqual(allowedRelations(edgeTypes, ['CodeSymbol'], ['Requirement']), ['implements', 'cites'])
})

const box = (id: string, link?: string) => ({ id, type: 'rectangle', link: link ?? null })
const ref = { source: '[[a]]', type: 'cites', target: '[[b]]' }
const arrow = (extra: { customData?: object; isDeleted?: boolean } = {}) => ({ customData: undefined as object | undefined, id: 'arrw', type: 'arrow', startBinding: { elementId: 'one' }, endBinding: { elementId: 'two' }, ...extra })

test('only an arrow between two linked shapes has ends', () => {
  const els = [box('one', '[[a]]'), box('two', '[[b]]'), arrow()]
  assert.deepEqual(arrowEnds(els, 'arrw'), { source: '[[a]]', target: '[[b]]' })
  assert.equal(arrowEnds([box('one', '[[a]]'), box('two'), arrow()], 'arrw'), undefined)
})

// @tg: verifies:: [[requirements#Drift badges]] {level: unit}
test('badges drift, missing edges and moved arrows', () => {
  const els = [box('one', '[[a]]'), box('two', '[[b]]'), arrow({ customData: { vaultdraw: { v: 1, edge: ref } } })]
  const found = badges(els, [{ source: 'tg.md/a#A', target: 'src/x.ts#f', message: 'stale' }], [])
  assert.deepEqual(found.map(b => [b.id, b.kind]), [['one', 'finding'], ['arrw', 'missing-edge']])
  const edges = [{ source: 'tg.md/a#A', type: 'cites', target: 'tg.md/b#B' }]
  assert.deepEqual(badges(els, [], edges), [])
  const moved = [els[0]!, box('two', '[[c]]'), els[2]!]
  assert.deepEqual(badges(moved, [], edges).map(b => b.kind), ['moved'])
})

test('a check finding badges the shape whose link is broken', () => {
  const found = badges([box('one', '[[gone]]')], [{ link: 'gone', message: 'broken link' }], [])
  assert.deepEqual(found.map(b => b.message), ['broken link'])
})

test('reports promoted references that appear and disappear', () => {
  const with_ = [arrow({ customData: { vaultdraw: { v: 1, edge: ref } } })]
  assert.deepEqual(edgeRefs(with_), [ref])
  assert.deepEqual(diffRefs(with_, [arrow()]), { removed: [ref], added: [] })
  assert.deepEqual(diffRefs(with_, [arrow({ isDeleted: true, customData: with_[0]!.customData as object })]).removed, [ref])
})
