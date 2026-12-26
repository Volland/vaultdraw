import * as vscode from 'vscode'
import { join, relative } from 'node:path'
import { isDrawing, newDrawing } from '../format/format.ts'
import { apply, around, PRESETS, refreshPatch } from '../graph/dashboard.ts'
import { TgCliProvider } from '../graph/provider.ts'
import { tgRoot } from '../links/root.ts'
import { graphFor } from './project.ts'

const NEEDS_DOCS = 'A dashboard needs a project with a tg.md/ or lat.md/ folder.'

export async function queryGraph(file: string, query: string) {
  const { graph, notice } = await graphFor(file)
  if (!(graph instanceof TgCliProvider)) throw new Error(notice ?? NEEDS_DOCS)
  return graph.query(query)
}

export type DashboardRequest = { uri: vscode.Uri; title: string; query: string }

/** Asks what to draw and where. The open file offers itself as the centre. */
async function ask(): Promise<DashboardRequest | undefined> {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined
  const open = vscode.window.activeTextEditor?.document.uri ?? tab?.uri
  const folder = (open && vscode.workspace.getWorkspaceFolder(open)) || vscode.workspace.workspaceFolders?.[0]
  const root = (open && tgRoot(open.fsPath)) || (folder && tgRoot(join(folder.uri.fsPath, '_')))
  if (!root) throw new Error(NEEDS_DOCS)
  const file = open?.scheme === 'file' && !open.fsPath.endsWith('.excalidraw.md') ? relative(root, open.fsPath).replace(/\\/g, '/') : undefined

  const custom = 'Write a query…'
  const picks = [
    ...PRESETS.map(p => ({ label: p.label, title: p.label, query: p.query })),
    ...(file && !file.startsWith('..') && !/["\\]/.test(file) ? [{ label: `Everything around ${file}`, title: `Around ${file}`, query: around(file) }] : []),
    { label: custom, title: 'Dashboard', query: '' },
  ]
  const pick = await vscode.window.showQuickPick(picks, { title: 'New dashboard: what should it show?' })
  if (!pick) return
  const query = pick.label === custom
    ? await vscode.window.showInputBox({ title: 'openCypher query', value: 'MATCH (a)-[r:depends_on]->(b) RETURN a, r, b', ignoreFocusOut: true })
    : pick.query
  if (!query) return
  const slug = pick.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  let home = vscode.Uri.file(root)
  for (const name of ['tg.md', 'lat.md']) {
    const dir = vscode.Uri.file(join(root, name))
    if (await vscode.workspace.fs.stat(dir).then(s => s.type === vscode.FileType.Directory, () => false)) { home = dir; break }
  }
  const uri = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.joinPath(home, `${slug}.excalidraw.md`), filters: { Drawing: ['md'] } })
  return uri && { uri, title: pick.title, query }
}

/** Writes a new drawing filled from the query and returns it. */
export async function createDashboard(request?: DashboardRequest): Promise<vscode.Uri | undefined> {
  const wanted = request ?? await ask()
  if (!wanted) return
  const { uri, title, query } = wanted
  const existing = await vscode.workspace.fs.readFile(uri).then(bytes => new TextDecoder().decode(bytes), () => undefined)
  if (existing !== undefined && isDrawing(existing)) throw new Error('That file is already a drawing. Open it and use Refresh Dashboard.')
  if (existing?.trim()) throw new Error('That file is not empty, so it was left alone.')
  const source = apply(newDrawing(), refreshPatch([], query, title, await queryGraph(uri.fsPath, query)))
  await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(source))
  return uri
}
