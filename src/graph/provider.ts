import { parseResult, type Result } from './dashboard.ts'
import type { Edge, EdgeType, Finding } from './model.ts'

export type Run = (args: string[]) => Promise<{ code: number; stdout: string; stderr: string }>
export type LinkPreview = {
  noop: unknown
  files: { path: string; base: string; diff: string }[]
  findings: { message: string }[]
}

export interface GraphProvider {
  readonly available: boolean
  findings(): Promise<Finding[]>
  edges(): Promise<Edge[]>
  edgeTypes(): Promise<EdgeType[]>
}

export class NullProvider implements GraphProvider {
  readonly available = false
  async findings(): Promise<Finding[]> { return [] }
  async edges(): Promise<Edge[]> { return [] }
  async edgeTypes(): Promise<EdgeType[]> { return [] }
}

export class TgError extends Error {}

export class TgCliProvider implements GraphProvider {
  readonly available = true
  private run: Run
  constructor(run: Run) { this.run = run }

  /** Exit 0 is ok and 1 is "ok, with findings"; anything else is a failure. */
  private async json<T>(args: string[]): Promise<T> {
    const { code, stdout, stderr } = await this.run(args)
    if (code !== 0 && code !== 1) throw new TgError(stderr.trim() || `tg ${args[0]} failed`)
    try { return JSON.parse(stdout) as T } catch { throw new TgError(stdout.trim() || stderr.trim() || `tg ${args[0]} gave no JSON`) }
  }

  async findings(): Promise<Finding[]> {
    const drift = await this.json<{ findings: Finding[] }>(['drift', '--json=compact'])
    const check = await this.json<{ findings: (Finding & { target?: string })[] }>(['check', '--json=compact'])
    // A check finding's target is the broken link as written, not a node id.
    return [...drift.findings, ...check.findings.map(({ target, ...finding }) => ({ ...finding, link: target }))]
  }

  async edges(): Promise<Edge[]> {
    type Node = { path?: string; symbol?: string }
    const { rows } = await this.json<{ rows: [Node, string, Node, number?][] }>(['cypher', '--code', 'annotated',
      'MATCH (a)-[r]->(b) WHERE NOT type(r) IN ["contains", "references"] RETURN properties(a), type(r), properties(b), r.sign', '--json=compact'])
    const id = (node: Node) => node.symbol ? `${node.path}#${node.symbol}` : node.path ?? ''
    return rows.map(([source, type, target, sign]) => ({ source: id(source), type, target: id(target), ...(sign === -1 ? { negative: true } : {}) }))
  }

  /** Runs a read-only query for a dashboard. */
  async query(cypher: string): Promise<Result> {
    return parseResult(await this.json(['cypher', '--code', 'annotated', this.value(cypher), '--json=compact']))
  }

  async edgeTypes(): Promise<EdgeType[]> {
    return (await this.json<{ edgeTypes: EdgeType[] }>(['ontology', '--json=compact'])).edgeTypes
  }

  /** The type labels of a section, such as Decision. */
  async types(id: string): Promise<string[]> {
    const { rows } = await this.json<{ rows: [string, string | string[]][] }>(
      ['cypher', 'MATCH (n:Section) RETURN n.path, n.type', '--json=compact'])
    return [rows.find(([path]) => path === id)?.[1] ?? []].flat()
  }

  async locate(query: string): Promise<{ id: string; file: string }[]> {
    return this.json(['locate', this.value(query), '--json=compact'])
  }

  async supports(command: 'unlink'): Promise<boolean> {
    return (await this.run(['help', command])).code === 0
  }

  private value(text: string): string {
    if (!text || text.startsWith('-')) throw new TgError(`Refusing to pass "${text}" to tg`)
    return text
  }

  private edit(command: 'link' | 'unlink', source: string, type: string, target: string, base?: string, negative?: boolean): Promise<LinkPreview> {
    const args = [command, this.value(source), this.value(type), this.value(target), '--json=compact', ...(negative ? ['--negative'] : [])]
    return this.json(base ? [...args, '--write', '--base', this.value(base)] : args)
  }

  /** A preview without base; with the preview's base it writes. */
  async link(source: string, type: string, target: string, base?: string, negative?: boolean): Promise<LinkPreview> {
    return this.edit('link', source, type, target, base, negative)
  }

  /** Only in `tg` 0.46.0 or later; ask `supports('unlink')` first. */
  async unlink(source: string, type: string, target: string, base?: string, negative?: boolean): Promise<LinkPreview> {
    return this.edit('unlink', source, type, target, base, negative)
  }
}
