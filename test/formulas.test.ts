import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newDrawing, readDrawing } from '../src/format/format.ts'
import { apply } from '../src/graph/dashboard.ts'
import { latexOf, oneLine } from '../src/links/formulas.ts'
import { formulaFile, renderFormula } from '../src/webview/formula.ts'

const ID = 'a'.repeat(40), OTHER = 'b'.repeat(40)
const svg = (dataURL: string) => Buffer.from(dataURL.slice(dataURL.indexOf(',') + 1), 'base64').toString()

// @tg: verifies:: [[requirements#Formulas]] {level: unit}
test('keeps LaTeX on one line and refuses what would not survive it', () => {
  assert.equal(oneLine(' a\n+ b '), 'a + b')
  assert.equal(oneLine('50\\%'), '50\\%')
  for (const bad of ['a % c', 'a \\\\% c', 'a $$ b', '$x$', '', '  ']) assert.equal(oneLine(bad), undefined, bad)
})

test('writes a formula line and reads it back, whole even over several lines', () => {
  const written = apply(newDrawing(), { elements: [], attachments: [{ id: ID, latex: 'E=mc^2' }, { id: OTHER, target: 'dot.png' }] })
  assert.ok(written.includes(`${ID}: $$E=mc^2$$`))
  const read = readDrawing(written)
  assert.deepEqual([...read.formulas], [[ID, 'E=mc^2']])
  assert.deepEqual([...read.attachments], [[OTHER, 'dot.png']])

  const spread = written.replace('$$E=mc^2$$', () => '$$\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}$$')
  assert.equal(readDrawing(spread).formulas.get(ID), '\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}')
  assert.equal(readDrawing(spread).attachments.get(OTHER), 'dot.png')
})

test('renders a picture that carries its LaTeX', async () => {
  for (const latex of ['E=mc^2', 'a<b \\& "c" π']) assert.equal(latexOf((await renderFormula(latex)).dataURL), latex)
  const [fraction, letter] = [await renderFormula('\\frac{a}{b}'), await renderFormula('x')]
  assert.ok(fraction.height > letter.height)
  assert.equal(fraction.error, undefined)
  const file = await formulaFile(ID, 'x')
  assert.deepEqual([file.id, file.mimeType], [ID, 'image/svg+xml'])
  assert.equal(latexOf('data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64')), undefined)
  assert.equal(latexOf('data:image/png;base64,AAAA'), undefined)
})

test('shows the source in red when LaTeX cannot be rendered', async () => {
  const picture = await renderFormula('\\nope{<x>}')
  assert.match(picture.error!, /Undefined control sequence/)
  assert.equal(latexOf(picture.dataURL), '\\nope{<x>}')
  assert.match(svg(picture.dataURL), /#c92a2a[\s\S]*\\nope\{&lt;x&gt;\}/)
})

// Excalidraw rewrites an SVG it takes in, moving the namespaces to the front.
test('finds the LaTeX wherever the root tag holds it, and only there', () => {
  const url = (markup: string) => 'data:image/svg+xml;base64,' + Buffer.from(markup).toString('base64')
  assert.equal(latexOf(url('<svg xmlns="http://www.w3.org/2000/svg" style="v: -1ex;" data-latex="x%5E2" width="9"></svg>')), 'x^2')
  assert.equal(latexOf(url('<svg xmlns="http://www.w3.org/2000/svg"><g data-latex="x"></g></svg>')), undefined)
})

test('one formula does not affect the next', async () => {
  for (const latex of ['\\label{eq} x', '\\label{eq} x']) assert.equal((await renderFormula(latex)).error, undefined)
  const before = await renderFormula('\\frac{1}{2}')
  await renderFormula('\\def\\frac{LEAK} \\frac')
  assert.deepEqual(await renderFormula('\\frac{1}{2}'), before)
})

test('a numbered formula has a width', async () => {
  const picture = await renderFormula('x \\tag{1}')
  assert.ok(picture.width > 0 && picture.error === undefined)
  assert.match(svg(picture.dataURL), new RegExp(`^<svg[^>]* width="${picture.width}"[^>]*>`))
  assert.match(svg(picture.dataURL), /^<svg[^>]* viewBox="0 0 /)
})

test('keeps the picture well formed whatever the LaTeX puts in an attribute', async () => {
  for (const latex of ['\\href{a?x=1&y=2}{z}', '\\class{a<b}{z}', '\\href{"><script>alert(1)</script>}{z}']) {
    const markup = svg((await renderFormula(latex)).dataURL)
    assert.ok(!markup.includes('<script'), latex)
    for (const [, value] of markup.matchAll(/="([^"]*)"/g)) assert.doesNotMatch(value!, /<|&(?![a-z]+;|#)/, latex)
  }
})

test('a broken data-latex is not a formula', () => {
  assert.equal(latexOf('data:image/svg+xml;base64,' + Buffer.from('<svg data-latex="50%"/>').toString('base64')), undefined)
})
