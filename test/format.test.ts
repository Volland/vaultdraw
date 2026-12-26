import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readDrawing, writeDrawing, isDrawing, newDrawing, type DrawingEdit } from '../src/format/format.ts'
import { createSceneDiff } from '../src/format/scene.ts'

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}.excalidraw.md`, import.meta.url), 'utf8')
const apply = (source: string, edits: DrawingEdit[]) => [...edits].sort((a, b) => b.from - a.from || b.to - a.to)
  .reduce((out, e) => out.slice(0, e.from) + e.text + out.slice(e.to), source)
const outsideDrawing = (s: string) => s.slice(0, s.indexOf('## Drawing'))

// @tg: verifies:: [[requirements#Safe editing]] {level: unit}
test('an untouched scene produces no edits', () => {
  for (const name of ['obsidian-saved', 'chunked', 'body-text']) {
    const { scene } = readDrawing(fixture(name))
    assert.deepEqual(writeDrawing(fixture(name), createSceneDiff(scene.elements.map(e => e.id))(scene.elements, scene.elements)), [], name)
  }
})

test('reads a drawing Obsidian saved, keeping links and customData', () => {
  const byId = new Map(readDrawing(fixture('obsidian-saved')).scene.elements.map(e => [e.id, e]))
  assert.equal(byId.get('p1boxA')!.link, '[[src/server.ts#App#listen]]')
  assert.equal((byId.get('p1arrw')!.customData as any).vaultdraw.edge.type, 'implements')
})

test('moving a shape changes only the drawing block', () => {
  for (const name of ['obsidian-saved', 'body-text']) {
    const source = fixture(name)
    const id = readDrawing(source).scene.elements[0]!.id
    const out = apply(source, writeDrawing(source, { elements: [{ id, fields: { x: 999 } }] }))
    assert.equal(outsideDrawing(out), outsideDrawing(source), name)
    assert.ok(out.endsWith(source.slice(source.lastIndexOf('```'))), name)
    assert.equal(readDrawing(out).scene.elements[0]!.x, 999)
  }
})

test('keeps the line wrapping of compressed data', () => {
  const source = fixture('chunked')
  const out = apply(source, writeDrawing(source, { elements: [{ id: readDrawing(source).scene.elements[0]!.id, fields: { x: 5 } }] }))
  const block = out.split('```compressed-json\n')[1]!.split('\n```')[0]!
  assert.ok(block.split('\n').filter(Boolean).every(line => line.length <= 256))
  assert.ok(block.includes('\n\n'))
})

test('keeps CRLF line endings', () => {
  const source = fixture('body-text').replace(/\n/g, '\r\n')
  const out = apply(source, writeDrawing(source, { elements: [{ id: 'p4boxB', fields: { link: '[[auth]]' } }] }))
  assert.equal(out.replace(/\r\n/g, '').includes('\n'), false)
  assert.equal(readDrawing(out).scene.elements.find(e => e.id === 'p4boxB')!.link, '[[auth]]')
})

test('a damaged drawing is refused', () => {
  const source = fixture('body-text').replace('"type": "excalidraw"', '"type": "excalidraw",,')
  assert.throws(() => readDrawing(source))
})

test('a new drawing is readable', () => {
  assert.ok(isDrawing(newDrawing()))
  assert.deepEqual(readDrawing(newDrawing()).scene.elements, [])
})
