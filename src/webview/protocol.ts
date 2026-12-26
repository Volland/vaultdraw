import type { DrawingPatch, Scene } from '../format/format.ts'
import type { Badge, EdgeRef } from '../graph/model.ts'
import type { Image } from '../links/pictures.ts'

export const VERSION = 1

export type Part = { html: string } | { mermaid: string } | { code: string }
export type Card = { title: string; parts?: Part[]; code?: string; missing?: string }

export type Format = 'png' | 'svg'

export type ToWebview =
  | { kind: 'load'; revision: number; scene: Scene; files: { id: string; dataURL: string; mimeType: string }[]; formulas: { id: string; latex: string }[]; keepView?: boolean }
  | { kind: 'cards'; cards: Record<string, Card> }
  | { kind: 'broken'; reason: string }
  | { kind: 'graph'; available: boolean; badges: Badge[]; notice?: string }
  | { kind: 'setLink'; id: string; link: string }
  | { kind: 'setRef'; id: string; ref: EdgeRef | null }
  | { kind: 'reveal'; id: string }
  | { kind: 'export'; format: Format }

export type FromWebview =
  | { kind: 'ready' }
  | { kind: 'patch'; revision: number; patch: DrawingPatch; images?: Image[] }
  | { kind: 'open'; link: string }
  | { kind: 'linkShape' | 'promote' | 'repair' | 'card' | 'box'; id: string }
  | { kind: 'undo' | 'redo' | 'save' | 'refreshDashboard' }
  | { kind: 'exported'; format: Format; data?: string; error?: string }

export function isFromWebview(message: unknown): message is FromWebview & { v: number } {
  const m = message as Record<string, unknown> | null
  if (!m || m.v !== VERSION) return false
  switch (m.kind) {
    case 'ready': case 'undo': case 'redo': case 'save': case 'refreshDashboard': return true
    case 'exported': return (m.format === 'png' || m.format === 'svg') && (typeof m.data === 'string' || typeof m.error === 'string')
    case 'open': return typeof m.link === 'string'
    case 'linkShape': case 'promote': case 'repair': case 'card': case 'box': return typeof m.id === 'string'
    case 'patch': return typeof m.revision === 'number' && Array.isArray((m.patch as { elements?: unknown })?.elements)
      && (m.images === undefined || Array.isArray(m.images) && m.images.every((i: Record<string, unknown>) =>
        [i?.id, i?.dataURL, i?.mimeType].every(v => typeof v === 'string')))
    default: return false
  }
}
