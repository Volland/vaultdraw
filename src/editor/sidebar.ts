import * as vscode from 'vscode'
import { basename, dirname, relative } from 'node:path'
import { issues, pointsAt, summarize, type Summary } from '../sidebar/model.ts'
import { label } from '../graph/model.ts'
import { parseLink } from '../links/links.ts'
import { TgCliProvider } from '../graph/provider.ts'
import { graphFor, linkRoot, tgRoot } from './project.ts'
import { EXCLUDE, resolveFile } from './links.ts'

const GLOB = '**/*.excalidraw.md'
type Drawing = { uri: vscode.Uri; summary?: Summary; error?: string }
export type Node = vscode.TreeItem & { children?: Node[] }

async function drawings(): Promise<Drawing[]> {
  const files = await vscode.workspace.findFiles(GLOB, EXCLUDE, 2000)
  const read = await Promise.all(files.map(async uri => {
    try {
      const open = vscode.workspace.textDocuments.find(document => document.uri.toString() === uri.toString())
      return { uri, summary: summarize(open?.getText() ?? new TextDecoder().decode(await vscode.workspace.fs.readFile(uri))) }
    } catch (error) {
      return { uri, error: (error as Error).message }
    }
  }))
  return read.sort((a, b) => a.uri.fsPath.localeCompare(b.uri.fsPath))
}

const name = (uri: vscode.Uri) => basename(uri.fsPath).replace(/(\.excalidraw)?\.md$/, '')

function item(label: string, more: Partial<Node> = {}): Node {
  return Object.assign(new vscode.TreeItem(label, more.children ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None), more)
}

const drawingItem = (uri: vscode.Uri, more: Partial<Node> = {}) => item(name(uri), {
  resourceUri: uri, iconPath: new vscode.ThemeIcon('edit'),
  description: relative(vscode.workspace.getWorkspaceFolder(uri)?.uri.fsPath ?? dirname(uri.fsPath), dirname(uri.fsPath)),
  command: { command: 'vaultdraw.reveal', title: 'Open', arguments: [uri, ''] }, ...more,
})

const shape = (uri: vscode.Uri, id: string, label: string, more: Partial<Node> = {}) =>
  item(label, { command: { command: 'vaultdraw.reveal', title: 'Show in drawing', arguments: [uri, id] }, ...more })

async function listDrawings(): Promise<Node[]> {
  return (await drawings()).map(({ uri, error }) => drawingItem(uri, error ? { iconPath: new vscode.ThemeIcon('lock'), tooltip: `Opens read-only: ${error}` } : {}))
}

// @tg: implements:: [[requirements#Left tab]]
async function listIssues(): Promise<Node[]> {
  // One tg run per project, however many drawings it holds.
  const graphs = new Map<string, Promise<[Awaited<ReturnType<TgCliProvider['findings']>>, Awaited<ReturnType<TgCliProvider['edges']>> | undefined, string?]>>()
  const graphOf = (file: string) => {
    const root = tgRoot(file) ?? ''
    if (!graphs.has(root)) graphs.set(root, graphFor(file).then(async ({ graph, notice }) => {
      try {
        const [findings, edges] = await Promise.all([graph.findings(), graph.edges()])
        return [findings, graph.available ? edges : undefined, notice]
      } catch (error) {
        return [[], undefined, `tg failed: ${(error as Error).message.split('\n')[0]}`]
      }
    }))
    return graphs.get(root)!
  }
  const out: Node[] = []
  const notices = new Set<string>()
  for (const { uri, summary, error } of await drawings()) {
    if (!summary) {
      out.push(drawingItem(uri, { children: [item(error!, { iconPath: new vscode.ThemeIcon('lock') })] }))
      continue
    }
    const root = linkRoot(uri)
    const missing = new Set<string>()
    for (const { link } of summary.links) {
      const parsed = parseLink(link)
      if (parsed && parsed.kind !== 'web' && !await resolveFile(parsed, root, uri.fsPath)) missing.add(link)
    }
    const [findings, edges, notice] = await graphOf(uri.fsPath)
    if (notice) notices.add(notice)
    const found = issues(summary, findings, edges, missing)
    if (found.length) out.push(drawingItem(uri, {
      children: found.map(issue => shape(uri, issue.id, issue.message, { iconPath: new vscode.ThemeIcon('warning'), tooltip: issue.message })),
    }))
  }
  return [...[...notices].map(notice => item(notice, { iconPath: new vscode.ThemeIcon('info') })), ...out]
}

/** The file in the active tab, whether it is shown as text or as a drawing. */
function activeFile(): vscode.Uri | undefined {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input
  if (input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputText) return input.uri
}

async function listLinks(): Promise<Node[]> {
  const uri = activeFile()
  if (!uri?.path.endsWith('.md')) return []
  const summary = (await drawings()).find(d => d.uri.toString() === uri.toString())?.summary
  if (!summary) return []
  const root = linkRoot(uri)
  const links = summary.links.map(({ id, link, label }) => shape(uri, id, label, {
    description: link, iconPath: new vscode.ThemeIcon(parseLink(link)?.kind === 'code' ? 'symbol-method' : 'link'), contextValue: 'link',
    command: { command: 'vaultdraw.openLink', title: 'Open link', arguments: [link, root, uri.fsPath] },
  }))
  const edges = summary.edges.map(({ id, ref }) => shape(uri, id, label(ref), { description: `${ref.source} → ${ref.target}`, iconPath: new vscode.ThemeIcon('arrow-right') }))
  return [
    ...(links.length ? [item('Links', { children: links })] : []),
    ...(edges.length ? [item('Typed edges', { children: edges })] : []),
  ]
}

async function listAppearances(): Promise<Node[]> {
  const uri = activeFile()
  if (!uri || uri.path.endsWith('.excalidraw.md')) return []
  const file = vscode.workspace.asRelativePath(uri, false)
  return (await drawings()).flatMap(drawing => {
    if (!drawing.summary) return []
    const hits = drawing.summary.links.filter(l => pointsAt(l.link, file))
    const embedded = drawing.summary.embeds.some(link => pointsAt(link, file))
    if (!hits.length && !embedded) return []
    return drawingItem(drawing.uri, hits.length ? { children: hits.map(hit => shape(drawing.uri, hit.id, hit.label, { description: hit.link })) } : {})
  })
}

class Tree implements vscode.TreeDataProvider<Node> {
  private changed = new vscode.EventEmitter<void>()
  readonly onDidChangeTreeData = this.changed.event
  private list: () => Promise<Node[]>
  constructor(list: () => Promise<Node[]>) { this.list = list }
  refresh() { this.changed.fire() }
  getTreeItem = (node: Node) => node
  getChildren = (node?: Node) => node ? node.children : this.list()
}

export function registerSidebar(context: vscode.ExtensionContext) {
  const trees = {
    drawings: new Tree(listDrawings), issues: new Tree(listIssues), links: new Tree(listLinks), appearsIn: new Tree(listAppearances),
  }
  let timer: NodeJS.Timeout | undefined
  const refresh = () => {
    clearTimeout(timer)
    timer = setTimeout(() => Object.values(trees).forEach(tree => tree.refresh()), 500)
  }
  const follow = () => { trees.links.refresh(); trees.appearsIn.refresh() }
  const watcher = vscode.workspace.createFileSystemWatcher(GLOB)
  context.subscriptions.push(
    ...Object.entries(trees).map(([id, tree]) => vscode.window.registerTreeDataProvider(`vaultdraw.${id}`, tree)),
    watcher, watcher.onDidCreate(refresh), watcher.onDidChange(refresh), watcher.onDidDelete(refresh),
    vscode.workspace.onDidSaveTextDocument(refresh),
    vscode.workspace.onDidGrantWorkspaceTrust(refresh),
    vscode.window.tabGroups.onDidChangeTabs(follow),
    vscode.window.tabGroups.onDidChangeTabGroups(follow),
    vscode.commands.registerCommand('vaultdraw.refresh', refresh),
    // Lets the extension test read what a view shows.
    vscode.commands.registerCommand('vaultdraw.viewItems', (id: keyof typeof trees) => trees[id].getChildren()),
  )
}
