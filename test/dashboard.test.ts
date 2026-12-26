import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readDrawing, newDrawing, writeDrawing, type Element } from '../src/format/format.ts'
import { badges, dashboardOf, edgeRefs, refOf } from '../src/graph/model.ts'
import { apply, around, parseResult, refreshPatch, type Result } from '../src/graph/dashboard.ts'
import { parseLink, sameTarget } from '../src/links/links.ts'

const node = (id: string, title = id.split('#').at(-1)!) => ({ _type: 'node', id, labels: [], properties: { title } })
const rel = (source: string, type: string, target: string) => ({ _type: 'relationship', type, source, target, properties: {} })
const DEC = 'tg.md/dec#Decisions#Short tokens', RULE = 'tg.md/rules#Constraints#Session limit', CODE = 'src/server.ts#App#listen', REQ = 'tg.md/req#Requirements#Listen'

const result = (...rows: [string, string, string][]): Result =>
  parseResult({ rows: rows.map(([a, type, b]) => [node(a), rel(a, type, b), node(b)]) })
const first = () => result([DEC, 'motivated_by', RULE], [CODE, 'implements', REQ])

const build = (data: Result, source = newDrawing()) => apply(source, refreshPatch(readDrawing(source).scene.elements, 'MATCH q', 'Why', data))
const live = (source: string) => readDrawing(source).scene.elements.filter(e => !e.isDeleted)
const data = (e: Element) => (e.customData as any)?.vaultdraw ?? {}
const boxes = (source: string) => live(source).filter(e => data(e).node)
const arrows = (source: string) => live(source).filter(e => e.type === 'arrow')
const change = (source: string, id: string, fields: Partial<Element>) => apply(source, { elements: [{ id, fields }] })

// @tg: verifies:: [[requirements#Living dashboards]] {level: unit}
test('reads nodes and relationships out of rows and paths, once each', () => {
  const parsed = parseResult({ rows: [[{ _type: 'path', nodes: [node(DEC), node(RULE)], relationships: [rel(DEC, 'motivated_by', RULE)] }], [node(DEC)]] })
  assert.deepEqual(parsed.nodes.map(n => n.id), [DEC, RULE])
  assert.equal(parsed.edges.length, 1)
})

test('draws a box per node with a link that names it, and a labelled arrow per edge', () => {
  const drawing = build(first())
  assert.equal(boxes(drawing).length, 4)
  for (const box of boxes(drawing)) {
    assert.ok(parseLink(box.link!), box.link!)
    assert.ok(sameTarget(box.link!, data(box).node), `${box.link} does not name ${data(box).node}`)
  }
  assert.equal(arrows(drawing).length, 2)
  assert.deepEqual(arrows(drawing).map(a => refOf(a)!.type).sort(), ['implements', 'motivated_by'])
  const labels = live(drawing).filter(e => e.type === 'text').map(e => e.text)
  assert.ok(labels.includes('motivated_by') && labels.includes('App.listen') && labels.includes('Short tokens'), labels.join())
  assert.equal(dashboardOf(live(drawing))!.query, 'MATCH q')
  // Source left of its target, and no two boxes on top of each other.
  const at = (id: string) => boxes(drawing).find(b => data(b).node === id)!
  assert.ok((at(DEC).x as number) < (at(RULE).x as number))
  assert.equal(new Set(boxes(drawing).map(b => `${b.x},${b.y}`)).size, 4)
  assert.deepEqual(badges(live(drawing), [], first().edges.map(e => ({ source: e.source, type: e.type, target: e.target }))), [])
})

test('boxes are ordered so arrows do not cross for nothing', () => {
  const a = 'tg.md/a#A', b = 'tg.md/b#B', x = 'tg.md/x#X', y = 'tg.md/y#Y'
  const drawing = build(result([a, 'r', y], [b, 'r', x]))
  const top = (id: string) => boxes(drawing).find(e => data(e).node === id)!.y as number
  assert.equal(top(a) < top(b), top(y) < top(x))
})

test('generated arrows are not promoted arrows: deleting one asks nothing', () => {
  assert.deepEqual(edgeRefs(live(build(first()))), [])
})

test('refresh with the same result changes nothing', () => {
  const drawing = build(first())
  assert.deepEqual(refreshPatch(readDrawing(drawing).scene.elements, 'MATCH q', 'Why', first()).elements, [])
})

test('refresh keeps moved boxes and hand drawings, and adds what is new', () => {
  let drawing = build(first())
  const moved = boxes(drawing)[0]!
  drawing = change(drawing, moved.id, { x: 999 })
  drawing = change(drawing, 'mynote01', { type: 'rectangle', x: 1, y: 2, width: 3, height: 4 })
  const next = build(result([DEC, 'motivated_by', RULE], [CODE, 'implements', REQ], [DEC, 'supersedes', 'tg.md/dec#Decisions#Long tokens']), drawing)
  assert.equal(boxes(next).find(b => b.id === moved.id)!.x, 999)
  assert.ok(live(next).some(e => e.id === 'mynote01'))
  assert.equal(boxes(next).length, 5)
  assert.equal(arrows(next).length, 3)
  const added = boxes(next).find(b => data(b).node.endsWith('Long tokens'))!
  assert.ok((added.y as number) > Math.max(...boxes(drawing).map(b => b.y as number)), 'a new box covers an old one')
})

test('what vanished turns dashed, and comes back solid', () => {
  const drawing = build(first())
  const smaller = build(result([DEC, 'motivated_by', RULE]), drawing)
  const gone = boxes(smaller).filter(b => data(b).gone)
  assert.deepEqual(gone.map(b => data(b).node).sort(), [CODE, REQ])
  assert.ok(gone.every(b => b.strokeStyle === 'dashed'))
  assert.equal(arrows(smaller).filter(a => data(a).gone).length, 1)
  assert.deepEqual(badges(live(smaller), [], [{ source: DEC, type: 'motivated_by', target: RULE }]), [])
  const back = build(first(), smaller)
  assert.ok(live(back).every(e => !data(e).gone && e.strokeStyle !== 'dashed'))
})

test('what the user deleted stays deleted', () => {
  let drawing = build(first())
  const box = boxes(drawing).find(b => data(b).node === REQ)!
  drawing = change(drawing, box.id, { isDeleted: true })
  drawing = change(drawing, arrows(drawing).find(a => refOf(a)!.type === 'motivated_by')!.id, { isDeleted: true })
  const next = build(first(), drawing)
  assert.equal(boxes(next).length, 3)
  assert.ok(!arrows(next).some(a => refOf(a)!.type === 'motivated_by'))
})

test('an edge the user drew and promoted is not drawn twice', () => {
  const drawing = build(result([DEC, 'motivated_by', RULE]))
  const generated = arrows(drawing)[0]!
  const mine = change(drawing, generated.id, { customData: { vaultdraw: { v: 1, edge: refOf(generated) } } })
  assert.deepEqual(refreshPatch(readDrawing(mine).scene.elements, 'MATCH q', 'Why', result([DEC, 'motivated_by', RULE])).elements, [])
})

test('refuses a result too big to read, and builds a query around a file', () => {
  const many = parseResult({ rows: Array.from({ length: 51 }, (_, i) => [node(`tg.md/a#A#${i}`)]) })
  assert.throws(() => refreshPatch([], 'q', 't', many), /51 nodes/)
  assert.throws(() => refreshPatch([], 'q', 't', parseResult({ rows: [] })), /nothing/)
  assert.match(around('src/server.ts'), /a\.path STARTS WITH "src\/server\.ts#"/)
  assert.throws(() => around('a"b.md'))
})

// Typed Graph's `tg dashboard` holds the same code and checks the same file.
test('draws the shared fixture the way `tg dashboard` does', () => {
  const fixture = JSON.parse(readFileSync(new URL('fixtures/dashboard-result.json', import.meta.url), 'utf8'))
  const drawing = apply(newDrawing(), refreshPatch([], 'MATCH q', 'Why', parseResult({ rows: fixture.rows })))
  const elements = readDrawing(drawing).scene.elements
    .map(e => [e.type, e.x, e.y, e.width, e.height, e.text ?? null, e.link ?? null, e.strokeStyle, e.strokeColor, (e as any).points ?? null])
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
  assert.deepEqual(elements, fixture.elements)
})
