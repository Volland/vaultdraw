// Where pictures pasted into a drawing are kept. Nothing here imports VS Code.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/webp': 'webp' }

export function imageName(id: string, mimeType: string, when: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const stamp = `${when.getFullYear()}${two(when.getMonth() + 1)}${two(when.getDate())}${two(when.getHours())}${two(when.getMinutes())}${two(when.getSeconds())}`
  return `Pasted Image ${stamp} ${id.replace(/[^\w-]/g, '').slice(0, 8)}.${EXTENSIONS[mimeType]}`
}

/** The bytes of a picture's data URL, or nothing when it is not a picture type a drawing can hold. */
export function decodeImage(dataURL: string, mimeType: string): Uint8Array | undefined {
  const found = /^data:([^;,]+)(;[^,]*)?,([\s\S]*)$/.exec(dataURL)
  if (!found || found[1] !== mimeType || !EXTENSIONS[mimeType]) return
  const [, , options = '', data = ''] = found
  return options.endsWith(';base64') ? Buffer.from(data, 'base64') : Buffer.from(decodeURIComponent(data))
}

/** The folder Obsidian's settings name for attachments; without them, the drawing's own folder. */
export function attachmentFolder(drawing: string): string {
  const here = dirname(drawing)
  for (let vault = here; ; vault = dirname(vault)) {
    if (existsSync(join(vault, '.obsidian'))) {
      let set: unknown
      try { set = JSON.parse(readFileSync(join(vault, '.obsidian', 'app.json'), 'utf8')).attachmentFolderPath } catch { return here }
      if (typeof set !== 'string') return here
      const folder = set === '.' || set.startsWith('./') ? resolve(here, set) : resolve(vault, set.replace(/^\/+/, ''))
      return relative(vault, folder).startsWith('..') ? here : folder
    }
    if (vault === dirname(vault)) return here
  }
}
