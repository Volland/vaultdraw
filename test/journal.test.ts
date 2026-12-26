import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Journal } from '../src/graph/journal.ts'

const ref = { source: '[[a]]', type: 'cites', target: '[[b]]' }

test('undo reverses the edge change and redo repeats it', () => {
  const journal = new Journal()
  journal.record('ink', 'typed', 'add', ref)
  assert.deepEqual(journal.replay('typed', 'ink'), [{ op: 'remove', ref }])
  assert.deepEqual(journal.replay('ink', 'typed'), [{ op: 'add', ref }])
})

test('undoing a removal writes the edge again', () => {
  const journal = new Journal()
  journal.record('typed', 'gone', 'remove', ref)
  assert.deepEqual(journal.replay('gone', 'typed'), [{ op: 'add', ref }])
})

test('other changes never touch the graph', () => {
  const journal = new Journal()
  journal.record('ink', 'typed', 'add', ref)
  assert.deepEqual(journal.replay('typed', 'typed and moved'), [])
})
