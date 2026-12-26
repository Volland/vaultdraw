import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { issues, pointsAt, summarize } from '../src/sidebar/model.ts'

const saved = readFileSync(new URL('fixtures/obsidian-saved.excalidraw.md', import.meta.url), 'utf8')
const summary = () => summarize(saved)

// @tg: verifies:: [[requirements#Left tab]] {level: unit}
test('lists the links and typed edges of a drawing', () => {
  assert.deepEqual(summary().links.map(l => l.label).sort(), ['auth#Token expiry', 'src/server.ts#App#listen'])
  assert.deepEqual(summary().edges.map(e => [e.id, e.ref.type]), [['p1arrw', 'implements']])
})

test('labels a shape with the text bound to it', () => {
  const elements = [
    { id: 'boxaaaaa', type: 'rectangle', link: '[[auth]]' },
    { id: 'textaaaa', type: 'text', containerId: 'boxaaaaa', text: 'Sign in\nsecond line' },
  ]
  const source = ['---', 'excalidraw-plugin: parsed', '---', '# Excalidraw Data', '## Text Elements', '%%', '## Drawing', '```json',
    JSON.stringify({ type: 'excalidraw', version: 2, elements }), '```', '%%', ''].join('\n')
  assert.deepEqual(summarize(source).links.map(l => l.label), ['Sign in'])
})

test('knows which files a link points at', () => {
  assert.ok(pointsAt('[[auth#Token expiry]]', 'docs/auth.md'))
  assert.ok(pointsAt('[[docs/auth]]', 'docs/auth.md'))
  assert.ok(pointsAt('[[src/server.ts#App#listen]]', 'src/server.ts'))
  assert.ok(pointsAt('[[dot.png]]', 'assets/dot.png'))
  assert.ok(!pointsAt('[[auth]]', 'docs/oauth.md'))
  assert.ok(!pointsAt('https://example.com', 'example.com'))
})

test('reports a link to nothing once, and tg findings', () => {
  const [note, code] = ['[[auth#Token expiry]]', '[[src/server.ts#App#listen]]'].map(link => summary().links.find(l => l.link === link)!)
  const written = [{ source: 'src/server.ts#App#listen', type: 'implements', target: 'auth#Token expiry' }]
  const found = issues(summary(), [{ source: 'src/server.ts#App#listen', message: 'code changed' }], written, new Set([note!.link]))
  assert.deepEqual(found.map(i => [i.id, i.message]).sort(), [
    [code!.id, 'code changed'],
    [note!.id, 'Nothing found for [[auth#Token expiry]]'],
  ].sort())
  const both = issues(summary(), [{ link: 'auth#Token expiry', message: 'broken link' }], written, new Set([note!.link]))
  assert.deepEqual(both.map(i => i.message), ['broken link'])
})

test('calls no edge missing when tg cannot be asked', () => {
  assert.deepEqual(issues(summary(), [], undefined, new Set()), [])
  assert.deepEqual(issues(summary(), [], [], new Set()).map(i => i.id), ['p1arrw'])
})
