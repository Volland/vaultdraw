/** Turns chosen files into picture shapes. The canvas's own image menu only works inside Obsidian. */
import { convertToExcalidrawElements } from '@zsviczian/excalidraw'

export const PICTURES = 'image/png,image/jpeg,image/gif,image/svg+xml,image/webp'
const WIDEST = 600

const read = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(file)
})

export async function pictureShapes(chosen: readonly File[]) {
  const shapes: any[] = [], files: any[] = []
  let x = 0
  for (const file of chosen) {
    if (!PICTURES.split(',').includes(file.type)) continue
    const dataURL = await read(file)
    const image = new Image()
    image.src = dataURL
    await image.decode()
    const hash = await crypto.subtle.digest('SHA-1', await file.arrayBuffer())
    const fileId = [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('')
    const width = Math.min(image.naturalWidth || WIDEST, WIDEST)
    const height = width * ((image.naturalHeight || 1) / (image.naturalWidth || 1))
    shapes.push({ type: 'image', fileId, x, y: 0, width, height })
    files.push({ id: fileId, dataURL, mimeType: file.type, created: Date.now() })
    x += width + 20
  }
  return { shapes: convertToExcalidrawElements(shapes, { regenerateIds: true }) as any[], files }
}
