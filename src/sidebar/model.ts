import { readDrawing, type Element } from '../format/format.ts'
import { badges, refOf, type Edge, type EdgeRef, type Finding } from '../graph/model.ts'
import { parseLink } from '../links/links.ts'

export type DrawingLink = { id: string; link: string; label: string }
export type Summary = { links: DrawingLink[]; edges: { id: string; ref: EdgeRef }[]; embeds: string[]; elements: Element[] }
export type Issue = { id: string; message: string }

/** What the left tab shows about one drawing. */
export function summarize(source: string): Summary {
  const { scene, attachments } = readDrawing(source)
  const elements = scene.elements.filter(element => !element.isDeleted)
  const text = (element: Element) => (element.type === 'text' ? element : elements.find(e => e.containerId === element.id && e.type === 'text'))?.text as string | undefined
  return {
    elements,
    links: elements.flatMap(e => e.link ? [{ id: e.id, link: e.link, label: text(e)?.split('\n')[0] || e.link.replace(/^!?\[\[|\]\]$/g, '') }] : []),
    edges: elements.flatMap(element => { const ref = refOf(element); return ref ? [{ id: element.id, ref }] : [] }),
    embeds: [...attachments.values()].map(target => `[[${target}]]`),
  }
}

/** Whether a link names this file. Obsidian links may leave out the folders and `.md`. */
export function pointsAt(link: string, file: string): boolean {
  const parsed = parseLink(link)
  if (!parsed || parsed.kind === 'web') return false
  const want = parsed.path.toLowerCase()
  const have = (parsed.kind === 'note' ? file.replace(/\.md$/i, '') : file).toLowerCase()
  return have === want || have.endsWith('/' + want)
}

/**
 * Badges as the editor shows them, plus links to nothing, which need no `tg`.
 * Without `edges` (no `tg` to ask) no edge is called missing.
 */
// @tg: implements:: [[requirements#Left tab]]
export function issues(summary: Summary, findings: readonly Finding[], edges: readonly Edge[] | undefined, missing: ReadonlySet<string>): Issue[] {
  const found = badges(summary.elements, findings, edges ?? []).filter(badge => edges || badge.kind !== 'missing-edge')
  const flagged = new Set(found.filter(badge => badge.kind === 'finding').map(badge => badge.id))
  return [
    ...found.map(({ id, message }) => ({ id, message })),
    ...summary.links.filter(l => missing.has(l.link) && !flagged.has(l.id)).map(l => ({ id: l.id, message: `Nothing found for ${l.link}` })),
  ]
}
