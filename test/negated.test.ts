import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newDrawing, readDrawing } from '../src/format/format.ts'
import { apply, parseResult, refreshPatch, type Result } from '../src/graph/dashboard.ts'
import { badges, diffRefs, label, refOf, sameEdge, type Shape } from '../src/graph/model.ts'
import { TgCliProvider } from '../src/graph/provider.ts'

const A = 'tg.md/dec#Decisions#Short tokens', B = 'tg.md/dec#Decisions#Stateless gateway'
const ref = { source: '[[dec#Short tokens]]', type: 'contradicts', target: '[[dec#Stateless gateway]]' }
const negated = { ...ref, negative: true }
const arrow = (edge: object): Shape[] => [
  { id: 'a', type: 'rectangle', link: ref.source }, { id: 'b', type: 'rectangle', link: ref.target },
  { id: 'c', type: 'arrow', startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' }, customData: { vaultdraw: { v: 1, edge } } },
]

// @tg: verifies:: [[requirements#Negated edges]] {level: unit}
test('an edge and its negation are different edges', () => {
  assert.equal(refOf(arrow(negated)[2]!)!.negative, true)
  assert.equal(sameEdge(negated, { source: A, type: 'contradicts', target: B, negative: true }), true)
  assert.equal(sameEdge(negated, { source: A, type: 'contradicts', target: B }), false)
  assert.equal(label(negated), '-contradicts')
  assert.equal(label(ref), 'contradicts')
  assert.deepEqual(diffRefs(arrow(ref), arrow(negated)), { removed: [ref], added: [negated] })
  assert.deepEqual(badges(arrow(negated), [], [{ source: A, type: 'contradicts', target: B, negative: true }]), [])
  assert.match(badges(arrow(negated), [], [{ source: A, type: 'contradicts', target: B }])[0]!.message, /"-contradicts"/)
})

test('tg is told the sign, and reports it', async () => {
  const calls: string[][] = []
  const tg = new TgCliProvider(async args => {
    calls.push(args)
    return { code: 0, stderr: '', stdout: args[0] === 'cypher'
      ? JSON.stringify({ rows: [[{ path: 'x.md' }, 'contradicts', { path: 'y.md' }, -1], [{ path: 'x.md' }, 'cites', { path: 'y.md' }, 1]] })
      : JSON.stringify({ noop: null, files: [], findings: [] }) }
  })
  assert.deepEqual(await tg.edges(), [{ source: 'x.md', type: 'contradicts', target: 'y.md', negative: true }, { source: 'x.md', type: 'cites', target: 'y.md' }])
  await tg.link('a', 'contradicts', 'b', undefined, true)
  await tg.unlink('a', 'contradicts', 'b', 'base', true)
  await tg.link('a', 'contradicts', 'b')
  assert.ok(calls[1]!.includes('--negative') && calls[2]!.includes('--negative') && !calls[3]!.includes('--negative'))
})

test('a dashboard draws a negated edge red, dashed and with its minus', () => {
  const node = (id: string) => ({ _type: 'node', id, labels: [], properties: { title: id.split('#').at(-1) } })
  const result = (sign: number): Result => parseResult({ rows: [[node(A), { _type: 'relationship', type: 'contradicts', sign, source: A, target: B, properties: {} }, node(B)]] })
  const build = (data: Result, source = newDrawing()) => apply(source, refreshPatch(readDrawing(source).scene.elements, 'q', 't', data))
  const arrows = (source: string) => readDrawing(source).scene.elements.filter(e => e.type === 'arrow' && !e.isDeleted)

  const drawing = build(result(-1))
  const [drawn] = arrows(drawing)
  assert.deepEqual([drawn!.strokeStyle, drawn!.strokeColor, refOf(drawn!)!.negative], ['dashed', '#d94848', true])
  assert.ok(readDrawing(drawing).scene.elements.some(e => e.text === '-contradicts'))
  assert.deepEqual(refreshPatch(readDrawing(drawing).scene.elements, 'q', 't', result(-1)).elements, [])

  // Vanished and back again keeps it dashed.
  const without = parseResult({ rows: [[node(A), node(B)]] })
  const back = build(result(-1), build(without, drawing))
  assert.equal(arrows(back)[0]!.strokeStyle, 'dashed')
  assert.equal(arrows(back)[0]!.opacity, 100)
})
