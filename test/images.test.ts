import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newDrawing, readDrawing } from '../src/format/format.ts'
import { apply } from '../src/graph/dashboard.ts'
import { attachmentFolder, decodeImage, imageName } from '../src/links/attachments.ts'
import { newImages } from '../src/links/pictures.ts'
import { isFromWebview, VERSION } from '../src/webview/protocol.ts'

const ID = 'f'.repeat(40)
const PNG = 'data:image/png;base64,' + Buffer.from('png!').toString('base64')

// @tg: verifies:: [[requirements#Images]] {level: unit}
test('names a picture and reads its bytes, and refuses other types', () => {
  assert.equal(imageName(ID, 'image/png', new Date(2026, 11, 26, 9, 5, 7)), 'Pasted Image 20261226090507 ffffffff.png')
  assert.equal(Buffer.from(decodeImage(PNG, 'image/png')!).toString(), 'png!')
  assert.equal(Buffer.from(decodeImage('data:image/svg+xml,%3Csvg%2F%3E', 'image/svg+xml')!).toString(), '<svg/>')
  assert.equal(decodeImage(PNG, 'image/jpeg'), undefined)
  assert.equal(decodeImage('data:text/html;base64,AAAA', 'text/html'), undefined)
})

test('saves where Obsidian would, and beside the drawing without a vault', () => {
  const vault = mkdtempSync(join(tmpdir(), 'vault-'))
  mkdirSync(join(vault, 'boards'))
  const drawing = join(vault, 'boards', 'a.excalidraw.md')
  assert.equal(attachmentFolder(drawing), join(vault, 'boards'))
  mkdirSync(join(vault, '.obsidian'))
  const set = (path: unknown) => writeFileSync(join(vault, '.obsidian', 'app.json'), JSON.stringify({ attachmentFolderPath: path }))
  for (const [value, folder] of [['/', vault], ['./', join(vault, 'boards')], ['./img', join(vault, 'boards', 'img')], ['assets', join(vault, 'assets')], ['../../out', join(vault, 'boards')]] as const) {
    set(value)
    assert.equal(attachmentFolder(drawing), folder, value)
  }
})

test('only pictures the drawing does not have yet are sent', () => {
  const element = (fileId: string, isDeleted = false) => ({ id: fileId, type: 'image', fileId, isDeleted })
  const files = { a: { dataURL: PNG, mimeType: 'image/png' }, b: { dataURL: PNG, mimeType: 'image/png' }, c: { dataURL: PNG, mimeType: 'image/png' } }
  assert.deepEqual(newImages([element('a'), element('b'), element('c', true), element('d')], files, new Set(['b'])), [{ id: 'a', dataURL: PNG, mimeType: 'image/png' }])
})

test('the embed is recorded where Obsidian looks', () => {
  const drawing = apply(newDrawing(), {
    elements: [{ id: 'imgimg01', fields: { type: 'image', fileId: ID, x: 0, y: 0 } }],
    attachments: [{ id: ID, target: 'Pasted Image 1 ffffffff.png' }],
  })
  assert.equal(readDrawing(drawing).attachments.get(ID), 'Pasted Image 1 ffffffff.png')
  assert.equal(readDrawing(drawing).scene.elements[0]!.fileId, ID)
})

test('a patch may carry picture data, and only well-formed data', () => {
  const patch = { v: VERSION, kind: 'patch', revision: 1, patch: { elements: [] } }
  assert.ok(isFromWebview({ ...patch, images: [{ id: 'a', dataURL: PNG, mimeType: 'image/png' }] }))
  assert.ok(!isFromWebview({ ...patch, images: [{ id: 'a' }] }))
})
