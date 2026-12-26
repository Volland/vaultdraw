export type Link =
  | { kind: 'note'; path: string; heading: string[] }
  | { kind: 'code'; path: string; symbol: string[] }
  | { kind: 'web'; url: string }

const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|py|rs|go|java|kt|swift|c|h|cpp|hpp|cs|rb|php|scala|sql)$/i

export function parseLink(link: string): Link | undefined {
  if (/^https?:\/\//i.test(link)) return { kind: 'web', url: link }
  const inner = /^!?\[\[([^\]\r\n]+)\]\]$/.exec(link)?.[1]
  if (!inner) return
  const [path = '', ...rest] = inner.split('|')[0]!.split('#').map(part => part.trim())
  // Links never leave the project.
  if (!path || path.startsWith('/') || /[\\:\0]/.test(path) || path.split('/').includes('..')) return
  return CODE.test(path) ? { kind: 'code', path, symbol: rest } : { kind: 'note', path: path.replace(/\.md$/i, ''), heading: rest }
}

const lower = (text: string) => text.toLowerCase()

/** Whether a drawing's link and a tg id name the same node. tg ids carry the full path and every heading. */
export function sameTarget(link: string, id: string): boolean {
  const parsed = parseLink(link) ?? parseLink(`[[${link}]]`)
  if (!parsed || parsed.kind === 'web') return false
  const [path = '', ...parts] = id.split('#')
  const want = lower(parsed.path), have = lower(path.replace(/\.md$/i, ''))
  if (have !== want && !have.endsWith('/' + want)) return false
  if (parsed.kind === 'code') return lower(parts.join('#')) === lower(parsed.symbol.join('#'))
  // A bare file link names its title section, which tg writes as the only heading.
  if (!parsed.heading.length) return parts.length <= 1
  return lower(parts.at(-1) ?? '') === lower(parsed.heading.at(-1)!)
}

export function findHeadingLine(source: string, heading: string[]): number | undefined {
  let wanted = 0, fence = ''
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (mark) {
      if (!fence) fence = mark
      else if (mark.startsWith(fence)) fence = ''
      continue
    }
    const title = !fence && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line)?.[1]
    if (title && lower(title) === lower(heading[wanted] ?? '') && ++wanted === heading.length) return index
  }
}

/** A heading with everything under it, up to the next heading of its level; the whole note for no heading. */
export function sectionText(source: string, heading: string[]): string | undefined {
  const lines = source.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, '').split(/\r?\n/)
  if (!heading.length) return lines.join('\n').trim()
  const start = findHeadingLine(lines.join('\n'), heading)
  if (start === undefined) return
  const level = /^#+/.exec(lines[start]!)![0].length
  let end = start + 1, fence = ''
  for (; end < lines.length; end++) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(lines[end]!)?.[1]
    if (mark) {
      if (!fence) fence = mark
      else if (mark.startsWith(fence)) fence = ''
    } else if (!fence && new RegExp(`^#{1,${level}}\\s`).test(lines[end]!)) break
  }
  return lines.slice(start, end).join('\n').trim()
}

/** Whether a link names something a card can show. */
export const cardable = (link: unknown): link is string => {
  const parsed = typeof link === 'string' ? parseLink(link) : undefined
  return parsed?.kind === 'note' || parsed?.kind === 'code'
}

export type Block = { markdown: string } | { mermaid: string }

/** A note cut at its Mermaid blocks, which are drawn as diagrams and not as Markdown. */
export function splitMermaid(source: string): Block[] {
  const out: Block[] = []
  let text: string[] = [], diagram: string[] | undefined, fence = ''
  const flush = () => {
    const markdown = text.join('\n').trim()
    if (markdown) out.push({ markdown })
    text = []
  }
  for (const line of source.split(/\r?\n/)) {
    const [, mark = '', info = ''] = /^ {0,3}(`{3,}|~{3,})\s*(.*?)\s*$/.exec(line) ?? []
    const closes = fence && mark.startsWith(fence) && !info
    if (diagram) {
      if (!closes) { diagram.push(line); continue }
      out.push({ mermaid: diagram.join('\n') })
      diagram = undefined, fence = ''
      continue
    }
    if (closes) fence = ''
    else if (!fence && mark) {
      fence = mark
      if (info === 'mermaid') { flush(); diagram = []; continue }
    }
    text.push(line)
  }
  if (diagram) out.push({ mermaid: diagram.join('\n') })
  flush()
  return out
}
