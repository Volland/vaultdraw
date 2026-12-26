// The browser side of pictures: the webview is bundled without Node.
export type Image = { id: string; dataURL: string; mimeType: string }

type Shape = { type: string; fileId?: string | null; isDeleted?: boolean }

/** The data of pictures on the canvas that the drawing file does not have yet. */
export function newImages(elements: readonly Shape[], files: Record<string, { dataURL: string; mimeType: string }>, saved: ReadonlySet<string>): Image[] {
  const ids = new Set(elements.flatMap(e => e.type === 'image' && !e.isDeleted && e.fileId && !saved.has(e.fileId) && files[e.fileId] ? [e.fileId] : []))
  return [...ids].map(id => ({ id, dataURL: files[id]!.dataURL, mimeType: files[id]!.mimeType }))
}
