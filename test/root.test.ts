import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { tgRoot } from '../src/links/root.ts'

// @tg: verifies:: [[requirements#Shape links]] {level: unit}
test('finds the project above the docs folder, not the docs index file', () => {
  for (const docs of ['tg.md', 'lat.md']) {
    const root = mkdtempSync(join(tmpdir(), 'vaultdraw-root-'))
    mkdirSync(join(root, docs))
    // The docs index shares its folder's name.
    writeFileSync(join(root, docs, docs), '# Index\n')
    assert.equal(tgRoot(join(root, docs, 'arch.excalidraw.md')), root)
  }
})

test('finds no project where there is no docs folder', () => {
  const root = mkdtempSync(join(tmpdir(), 'vaultdraw-root-'))
  writeFileSync(join(root, 'tg.md'), 'a note that happens to have this name\n')
  assert.equal(tgRoot(join(root, 'a.excalidraw.md')), undefined)
})
