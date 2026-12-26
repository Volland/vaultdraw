import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readDrawing, newDrawing, writeDrawing } from '../src/format/format.ts'
import { apply, refreshPatch } from '../src/graph/dashboard.ts'
import { toBox, toCard } from '../src/graph/cards.ts'
import { sectionText } from '../src/links/links.ts'

const note = '---\ntags: [a]\n---\n# Title\n\nIntro.\n\n## One\n\nFirst.\n\n```\n## not a heading\n```\n\n### Sub\n\nDeeper.\n\n## Two\n\nSecond.\n'

test('a section runs to the next heading of its level', () => {
  assert.equal(sectionText(note, ['One']), '## One\n\nFirst.\n\n```\n## not a heading\n```\n\n### Sub\n\nDeeper.')
  assert.equal(sectionText(note, ['Title', 'Two']), '## Two\n\nSecond.')
  assert.ok(sectionText(note, [])!.startsWith('# Title'))
  assert.equal(sectionText(note, ['Missing']), undefined)
})

const result = {
  nodes: [{ id: 'tg.md/d#D#A', title: 'A' }, { id: 'tg.md/c#C#B', title: 'B' }],
  edges: [{ source: 'tg.md/d#D#A', type: 'motivated_by', target: 'tg.md/c#C#B' }],
}
const board = () => apply(newDrawing(), refreshPatch([], 'q', 'Why', result))
const elements = (source: string) => readDrawing(source).scene.elements
const boxOf = (source: string, node: string) => elements(source).find(e => (e.customData as any)?.vaultdraw?.node === node)!
const arrowOf = (source: string) => elements(source).find(e => e.type === 'arrow')!
const textIn = (source: string, id: string) => elements(source).find(e => !e.isDeleted && e.containerId === id)
const end = (arrow: any) => [arrow.x + arrow.points.at(-1)[0], arrow.y + arrow.points.at(-1)[1]].map(Math.round)

// @tg: verifies:: [[requirements#Cards]] {level: unit}
test('a box becomes an embeddable card with the same id, link and arrows', () => {
  const before = board()
  const box = boxOf(before, 'tg.md/c#C#B')
  const after = apply(before, toCard(elements(before), box.id))
  const card = boxOf(after, 'tg.md/c#C#B')
  assert.equal(card.type, 'embeddable')
  assert.equal(card.id, box.id)
  assert.equal(card.link, '[[tg.md/c#C#B]]')
  assert.ok(after.includes(`${card.id}: [[tg.md/c#C#B]]`))
  assert.ok(Number(card.width) >= 400 && Number(card.height) >= 300)
  assert.equal(textIn(after, card.id), undefined)
  assert.deepEqual((card.boundElements as any[]).map(b => b.type), ['arrow'])
  const arrow = arrowOf(after) as any
  assert.equal(arrow.endBinding.elementId, card.id)
  // The arrow still ends at the middle of the card's left side.
  assert.deepEqual(end(arrow), [Number(card.x) - 6, Number(card.y) + Number(card.height) / 2].map(Math.round))
})

test('a card turns back into the box it was', () => {
  const before = board()
  const box = boxOf(before, 'tg.md/c#C#B')
  const card = apply(before, toCard(elements(before), box.id))
  const after = apply(card, toBox(elements(card), box.id))
  const back = boxOf(after, 'tg.md/c#C#B')
  assert.deepEqual([back.type, back.width, back.height], [box.type, box.width, box.height])
  assert.equal(textIn(after, box.id)!.originalText, 'B')
  assert.deepEqual(end(arrowOf(after)), end(arrowOf(before)))
  assert.equal((back.customData as any).vaultdraw.card, undefined)
})

test('a card made in Obsidian turns into a box labelled by its link', () => {
  const source = apply(newDrawing(), { elements: [{ id: 'obsCard1', fields: { type: 'embeddable', x: 0, y: 0, width: 400, height: 300, link: '[[auth#Token expiry]]' } }] })
  const after = apply(source, toBox(elements(source), 'obsCard1'))
  assert.equal(elements(after)[0]!.type, 'rectangle')
  assert.equal(textIn(after, 'obsCard1')!.originalText, 'Token expiry')
})

test('only a shape with a wiki link becomes a card', () => {
  const source = apply(newDrawing(), { elements: [{ id: 'webShape', fields: { type: 'rectangle', link: 'https://example.com' } }] })
  assert.throws(() => toCard(elements(source), 'webShape'), /note or code/)
})

test('refresh leaves a card a card', () => {
  const before = board()
  const card = apply(before, toCard(elements(before), boxOf(before, 'tg.md/c#C#B').id))
  assert.deepEqual(writeDrawing(card, refreshPatch(elements(card), 'q', '', result)), [])
})
