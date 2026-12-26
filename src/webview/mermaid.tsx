import { useState } from 'react'
import { convertToExcalidrawElements } from '@zsviczian/excalidraw'

/** Turns Mermaid text into ordinary shapes. The converter is loaded only when first used. */
// @tg: implements:: [[requirements#Mermaid diagrams]]
export async function toShapes(source: string): Promise<any[]> {
  const { parseMermaidToExcalidraw } = await import('@excalidraw/mermaid-to-excalidraw')
  const { elements } = await parseMermaidToExcalidraw(source)
  // Some diagram types only convert to a picture, which a drawing saved here cannot keep.
  if (elements.some(element => element.type === 'image')) {
    throw new Error('This diagram type only converts to a picture, which cannot be saved yet. Put it in a note and show the note as a card.')
  }
  return convertToExcalidrawElements(elements as any, { regenerateIds: true }) as any[]
}

export function MermaidPanel({ insert, close }: { insert(shapes: any[]): void; close(): void }) {
  const [source, setSource] = useState('flowchart LR\n  A[Start] --> B[End]')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  async function add() {
    setBusy(true)
    setError(undefined)
    try {
      insert(await toShapes(source))
      close()
    } catch (failed) {
      setError((failed as Error).message)
      setBusy(false)
    }
  }
  return <div className="mermaid-panel" role="dialog" aria-label="Mermaid to shapes"
    onKeyDown={event => { if (event.key === 'Escape') close(); event.stopPropagation() }}>
    <strong>Mermaid to shapes</strong>
    <textarea autoFocus spellCheck={false} value={source} onChange={event => setSource(event.target.value)} />
    {error && <p>{error}</p>}
    <div>
      <button onClick={close}>Cancel</button>
      <button onClick={add} disabled={busy || !source.trim()}>Insert</button>
    </div>
  </div>
}
