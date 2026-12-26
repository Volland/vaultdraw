import { useEffect, useState } from 'react'
import { convertToExcalidrawElements } from '@zsviczian/excalidraw'
import { oneLine } from '../links/formulas.ts'
import { renderFormula, type Picture } from './formula.ts'

/** The shape and picture for one formula; the same LaTeX gives the same file id. */
export async function formulaShape({ dataURL, width, height }: Picture) {
  const hash = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(dataURL))
  const fileId = [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('')
  return {
    shapes: convertToExcalidrawElements([{ type: 'image', fileId: fileId as any, x: 0, y: 0, width, height }], { regenerateIds: true }) as any[],
    files: [{ id: fileId, dataURL, mimeType: 'image/svg+xml', created: Date.now() }],
  }
}

// @tg: implements:: [[requirements#Formulas]]
export function FormulaPanel({ insert, close }: { insert(shapes: any[], files: any[]): void; close(): void }) {
  const [source, setSource] = useState('E = mc^2')
  const [preview, setPreview] = useState<Picture>()
  const [refused, setRefused] = useState<string>()

  useEffect(() => {
    let stale = false
    setPreview(undefined)
    const latex = oneLine(source)
    setRefused(latex || !source.trim() ? undefined : 'A formula cannot hold $$, start or end with $, or have an unescaped %.')
    if (latex) void renderFormula(latex).then(picture => { if (!stale) setPreview(picture) })
    return () => { stale = true }
  }, [source])

  async function add() {
    const { shapes, files } = await formulaShape(preview!)
    insert(shapes, files)
    close()
  }

  const error = refused ?? preview?.error
  // The second class is the Mermaid panel's look, and its own keys and undo.
  return <div className="mermaid-panel formula-panel" role="dialog" aria-label="Insert formula"
    onKeyDown={event => { if (event.key === 'Escape') close(); event.stopPropagation() }}>
    <strong>Formula (LaTeX)</strong>
    <textarea autoFocus spellCheck={false} value={source} onChange={event => setSource(event.target.value)} />
    <figure>{preview && !preview.error && <img src={preview.dataURL} width={preview.width} height={preview.height} alt="Preview" />}</figure>
    {error && <p>{error}</p>}
    <div>
      <button onClick={close}>Cancel</button>
      <button onClick={add} disabled={!preview || !!preview.error}>Insert</button>
    </div>
  </div>
}
