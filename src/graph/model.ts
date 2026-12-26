import { sameTarget } from '../links/links.ts'

export type Shape = {
  id: string; type: string; link?: string | null; isDeleted?: boolean; customData?: object
  startBinding?: { elementId: string } | null; endBinding?: { elementId: string } | null
}
export type EdgeRef = { source: string; type: string; target: string; negative?: boolean }
export type Edge = EdgeRef
export type Finding = { source?: string; target?: string; file?: string; link?: string; message: string }
/** `null` is how `tg` says that an end takes any type. */
export type EdgeType = { type: string; from: string[] | null; to: string[] | null }
export type Badge = { id: string; kind: 'finding' | 'missing-edge' | 'moved'; message: string }

export const refOf = (element: Shape): EdgeRef | undefined => {
  const data = element.customData as { vaultdraw?: { v?: number; edge?: EdgeRef } } | undefined
  const edge = data?.vaultdraw?.v === 1 ? data.vaultdraw.edge : undefined
  return edge && [edge.source, edge.type, edge.target].every(v => typeof v === 'string') ? edge : undefined
}

/** The relation as it is written: a negated one starts with a minus. */
export const label = (ref: EdgeRef) => (ref.negative ? '-' : '') + ref.type

/** Whether a drawing's reference and a written edge are the same edge, sign included. */
export const sameEdge = (ref: EdgeRef, edge: Edge) => edge.type === ref.type && Boolean(edge.negative) === Boolean(ref.negative)
  && sameTarget(ref.source, edge.source) && sameTarget(ref.target, edge.target)

const live = (elements: readonly Shape[]) => elements.filter(element => !element.isDeleted)

const marks = (element: Shape) => (element.customData as { vaultdraw?: { shows?: string; gone?: boolean } } | undefined)?.vaultdraw

/** Promoted arrows only: an arrow a dashboard generated may be deleted without touching the source. */
export const edgeRefs = (elements: readonly Shape[]): EdgeRef[] => live(elements).flatMap(element => marks(element)?.shows ? [] : refOf(element) ?? [])

const key = (ref: EdgeRef) => JSON.stringify([ref.source, label(ref), ref.target])

export function diffRefs(before: readonly Shape[], after: readonly Shape[]) {
  const old = edgeRefs(before), next = edgeRefs(after)
  const without = (list: EdgeRef[], other: EdgeRef[]) => list.filter(ref => !other.some(o => key(o) === key(ref)))
  return { removed: without(old, next), added: without(next, old) }
}

export function arrowEnds(elements: readonly Shape[], arrowId: string) {
  const byId = new Map(live(elements).map(element => [element.id, element]))
  const arrow = byId.get(arrowId)
  if (arrow?.type !== 'arrow') return
  const source = byId.get(arrow.startBinding?.elementId ?? '')?.link
  const target = byId.get(arrow.endBinding?.elementId ?? '')?.link
  return source && target ? { source, target } : undefined
}

export function allowedRelations(edgeTypes: readonly EdgeType[], from: string[], to: string[]): string[] {
  const fits = (allowed: string[] | null, have: string[]) => !allowed || allowed.includes('any') || have.some(type => allowed.includes(type))
  return edgeTypes.filter(edge => fits(edge.from, from) && fits(edge.to, to)).map(edge => edge.type)
}

// @tg: implements:: [[requirements#Drift badges]]
export function badges(elements: readonly Shape[], findings: readonly Finding[], edges: readonly Edge[]): Badge[] {
  const out: Badge[] = []
  for (const element of live(elements)) {
    if (element.link) {
      const messages = findings.filter(finding => (finding.link && `[[${finding.link}]]` === element.link)
        || [finding.source, finding.target].some(id => id && sameTarget(element.link!, id))).map(f => f.message)
      if (messages.length) out.push({ id: element.id, kind: 'finding', message: messages.join('\n') })
    }
    const ref = refOf(element)
    // A dashboard already draws what vanished as dashed.
    if (!ref || marks(element)?.gone) continue
    const ends = arrowEnds(elements, element.id)
    if (!ends || ends.source !== ref.source || ends.target !== ref.target) {
      out.push({ id: element.id, kind: 'moved', message: `This arrow no longer joins ${ref.source} and ${ref.target}.` })
    } else if (!edges.some(edge => sameEdge(ref, edge))) {
      out.push({ id: element.id, kind: 'missing-edge', message: `The edge "${label(ref)}" is no longer written in ${ref.source}.` })
    }
  }
  return out
}

export type Dashboard = { id: string; query: string; seen: string[] }

/** The query a drawing is generated from, if it is a dashboard. */
export function dashboardOf(elements: readonly Shape[]): Dashboard | undefined {
  for (const element of elements) {
    const found = !element.isDeleted && (element.customData as { vaultdraw?: { dashboard?: { query?: unknown; seen?: string[] } } } | undefined)?.vaultdraw?.dashboard
    if (found && typeof found.query === 'string') return { id: element.id, query: found.query, seen: found.seen ?? [] }
  }
}
