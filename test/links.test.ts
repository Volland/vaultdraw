import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseLink, sameTarget, findHeadingLine, splitMermaid } from '../src/links/links.ts'

// @tg: verifies:: [[requirements#Shape links]] {level: unit}
test('parses note, heading, code and web links', () => {
  assert.deepEqual(parseLink('[[auth]]'), { kind: 'note', path: 'auth', heading: [] })
  assert.deepEqual(parseLink('[[auth#Token expiry|expiry]]'), { kind: 'note', path: 'auth', heading: ['Token expiry'] })
  assert.deepEqual(parseLink('[[src/server.ts#App#listen]]'), { kind: 'code', path: 'src/server.ts', symbol: ['App', 'listen'] })
  assert.deepEqual(parseLink('https://example.com'), { kind: 'web', url: 'https://example.com' })
  assert.equal(parseLink('plain'), undefined)
})

test('refuses paths that leave the project', () => {
  assert.equal(parseLink('[[../secrets]]'), undefined)
  assert.equal(parseLink('[[/etc/passwd]]'), undefined)
  assert.equal(parseLink('javascript:alert(1)'), undefined)
})

test('matches a short link against a full tg id', () => {
  assert.ok(sameTarget('[[auth#Token expiry]]', 'tg.md/auth#Auth#Token expiry'))
  assert.ok(sameTarget('[[auth]]', 'tg.md/auth#Auth'))
  assert.ok(sameTarget('[[src/server.ts#App#listen]]', 'src/server.ts#App#listen'))
  assert.equal(sameTarget('[[auth#Token expiry]]', 'tg.md/oauth#Auth#Token expiry'), false)
  assert.equal(sameTarget('[[auth]]', 'tg.md/auth#Auth#Token expiry'), false)
})

test('finds a heading line, ignoring code fences', () => {
  assert.equal(findHeadingLine('# A\n```\n## B\n```\n## B\n', ['B']), 4)
  assert.equal(findHeadingLine('# A\n', ['Z']), undefined)
})

// @tg: verifies:: [[requirements#Mermaid diagrams]] {level: unit}
test('splits a note into Markdown and Mermaid blocks', () => {
  const note = '# T\n\n```mermaid\nflowchart LR\n  a --> b\n```\n\nAfter.\n\n```ts\nx\n```\n'
  assert.deepEqual(splitMermaid(note), [
    { markdown: '# T' }, { mermaid: 'flowchart LR\n  a --> b' }, { markdown: 'After.\n\n```ts\nx\n```' },
  ])
  // A mermaid fence quoted inside another block is only text.
  const quoted = '````md\n```mermaid\na\n```\n````'
  assert.deepEqual(splitMermaid(quoted), [{ markdown: quoted }])
  assert.deepEqual(splitMermaid('~~~ mermaid\npie\n~~~'), [{ mermaid: 'pie' }])
})
