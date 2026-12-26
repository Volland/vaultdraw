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
