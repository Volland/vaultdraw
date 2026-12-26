// A card is an `embeddable` element whose link names a note or code; only the link is stored. Nothing here imports VS Code.
import type { DrawingPatch, Element } from '../format/format.ts'
import { cardable } from '../links/links.ts'
import { id, random, words, wrap } from './dashboard.ts'

export const CARD = { width: 400, height: 300 }
const SHAPES = ['rectangle', 'ellipse', 'diamond']
type Was = { type: string; width: number; height: number; label: string }

const vaultdraw = (element: Element) => (element.customData as { vaultdraw?: { card?: Was } } | undefined)?.vaultdraw
const bumped = (element: Element) => ({ version: Number(element.version ?? 1) + 1, versionNonce: random() })
const boundOf = (element: Element) => (element.boundElements ?? []) as { id: string; type: string }[]

function find(elements: readonly Element[], elementId: string) {
  const found = elements.find(element => element.id === elementId && !element.isDeleted)
  if (!found) throw new Error('That shape is no longer in the drawing.')
  return found
}

/** Arrows are not re-routed when a drawing loads, so their ends move here with the side they are attached to. */
function follow(elements: readonly Element[], shape: Element, width: number, height: number): DrawingPatch['elements'] {
  const dw = width - Number(shape.width), dh = height - Number(shape.height)
  return elements.filter(element => element.type === 'arrow' && !element.isDeleted).flatMap(arrow => {
    const delta = (end: 'startBinding' | 'endBinding') => {
      const binding = arrow[end] as { elementId?: string; fixedPoint?: [number, number] } | null | undefined
      return binding?.elementId === shape.id && binding.fixedPoint ? [binding.fixedPoint[0] * dw, binding.fixedPoint[1] * dh] as const : undefined
    }
    const start = delta('startBinding'), end = delta('endBinding')
    if (!start && !end) return []
    const [sx, sy] = start ?? [0, 0], [ex, ey] = end ?? [0, 0]
    const old = arrow.points as [number, number][]
    const points = old.map(([x, y], i) => i === 0 ? [x, y] : i === old.length - 1 ? [x - sx + ex, y - sy + ey] : [x - sx, y - sy])
    const xs = points.map(p => p[0]!), ys = points.map(p => p[1]!)
    const moved = {
      id: arrow.id,
      fields: {
        x: Number(arrow.x) + sx, y: Number(arrow.y) + sy, points, ...bumped(arrow),
        width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
      } as Partial<Element>,
    }
    const labels = elements.filter(e => e.containerId === arrow.id && !e.isDeleted)
      .map(e => ({ id: e.id, fields: { x: Number(e.x) + (sx + ex) / 2, y: Number(e.y) + (sy + ey) / 2, ...bumped(e) } as Partial<Element> }))
    return [moved, ...labels]
  })
}

// @tg: implements:: [[requirements#Cards]]
export function toCard(elements: readonly Element[], elementId: string): DrawingPatch {
  const shape = find(elements, elementId)
  if (!SHAPES.includes(shape.type) || !cardable(shape.link)) throw new Error('Link this shape to a note or code first.')
  const text = elements.find(e => e.containerId === shape.id && !e.isDeleted)
  const width = Math.max(Number(shape.width), CARD.width), height = Math.max(Number(shape.height), CARD.height)
  const was: Was = { type: shape.type, width: Number(shape.width), height: Number(shape.height), label: text?.originalText ?? text?.text ?? '' }
  return {
    elements: [
      {
        id: shape.id,
        fields: {
          type: 'embeddable', width, height, link: shape.link, ...bumped(shape),
          boundElements: boundOf(shape).filter(bound => bound.id !== text?.id),
          customData: { ...shape.customData as object, vaultdraw: { v: 1, ...vaultdraw(shape), card: was } },
        },
      },
      ...(text ? [{ id: text.id, fields: { isDeleted: true, ...bumped(text) } }] : []),
      ...follow(elements, shape, width, height),
    ],
  }
}

export function toBox(elements: readonly Element[], elementId: string): DrawingPatch {
  const card = find(elements, elementId)
  if (card.type !== 'embeddable') throw new Error('That shape is not a card.')
  const { card: was, ...kept } = vaultdraw(card) ?? {}
  const width = was?.width ?? Number(card.width), height = was?.height ?? Number(card.height)
  // A card made in Obsidian has no label to restore, so its link names it.
  const label = was?.label || wrap(String(card.link ?? '').replace(/^!?\[\[|\]\]$/g, '').split('|')[0]!.split(/[#/]/).at(-1)!)
  const textId = id()
  const { vaultdraw: _old, ...data } = (card.customData ?? {}) as Record<string, unknown>
  return {
    elements: [
      {
        id: card.id,
        fields: {
          type: was?.type ?? 'rectangle', width, height, ...bumped(card),
          boundElements: [...boundOf(card), { type: 'text', id: textId }],
          customData: Object.keys(kept).length > 1 ? { ...data, vaultdraw: kept } : data,
        },
      },
      { id: textId, fields: words(label, Number(card.x) + width / 2, Number(card.y) + height / 2, 16, { containerId: card.id }) },
      ...follow(elements, card, width, height),
    ],
  }
}
