import type { EdgeRef } from './model.ts'

type Op = 'add' | 'remove'
type Entry = { before: string; after: string; op: Op; ref: EdgeRef }

/** Remembers which drawing changes also changed the graph, so undo and redo can take the edge with them. */
export class Journal {
  private entries: Entry[] = []

  record(before: string, after: string, op: Op, ref: EdgeRef) {
    this.entries.push({ before, after, op, ref })
  }

  /** The graph changes to make when the drawing text goes from one state to another by undo or redo. */
  replay(from: string, to: string): { op: Op; ref: EdgeRef }[] {
    return this.entries.flatMap(({ before, after, op, ref }) => {
      if (from === before && to === after) return [{ op, ref }]
      if (from === after && to === before) return [{ op: op === 'add' ? 'remove' as const : 'add' as const, ref }]
      return []
    })
  }
}
