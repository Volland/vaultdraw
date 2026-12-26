import { statSync } from 'node:fs'
import { dirname, join } from 'node:path'

const isFolder = (path: string) => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false

/** The nearest folder above the drawing that holds a Typed Graph docs folder. */
export function tgRoot(file: string): string | undefined {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    // A file called `tg.md`, such as the docs index, is not a docs folder.
    if (['tg.md', 'lat.md', '.tg'].some(name => isFolder(join(dir, name)))) return dir
    if (dir === dirname(dir)) return
  }
}
