import * as vscode from 'vscode'
import { randomUUID } from 'node:crypto'
import { basename, extname } from 'node:path'
import { isDrawing, newDrawing, readDrawing, writeDrawing, type DrawingPatch } from '../format/format.ts'
import { arrowEnds, badges, dashboardOf, diffRefs, label, refOf, sameEdge, type EdgeRef } from '../graph/model.ts'
import { Journal } from '../graph/journal.ts'
import { TgCliProvider } from '../graph/provider.ts'
import { attachmentFolder, decodeImage, imageName } from '../links/attachments.ts'
import { latexOf, oneLine } from '../links/formulas.ts'
import type { Image } from '../links/pictures.ts'
import { parseLink } from '../links/links.ts'
import { isFromWebview, type Format, type FromWebview, type ToWebview } from '../webview/protocol.ts'
import { graphFor, linkRoot } from './project.ts'
import { openLink, pickLink, resolveFile } from './links.ts'
import { changeEdge, nodeId, pickRelation, type Project } from './graph.ts'
import { registerSidebar } from './sidebar.ts'
import { createDashboard, queryGraph, type DashboardRequest } from './dashboard.ts'
import { refreshPatch } from '../graph/dashboard.ts'
import { toBox, toCard } from '../graph/cards.ts'
import { readCards } from './cards.ts'

const VIEW = 'vaultdraw.drawing'
// Lets the extension test confirm that the webview's script ran, and send what the webview would.
const ready = new Set<string>()
type Open = { reveal(id: string): void; send(message: Record<string, unknown>): Promise<void>; export(format: Format, to?: vscode.Uri): Promise<void> }
const editors = new Map<string, Open>()
const IMAGES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp' }

export function activate(context: vscode.ExtensionContext) {
  const editor: vscode.CustomTextEditorProvider = { resolveCustomTextEditor: (document, panel) => open(context, document, panel) }
  const options = { webviewOptions: { retainContextWhenHidden: true } }
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(VIEW, editor, options),
    vscode.window.registerCustomEditorProvider('vaultdraw.anyDrawing', editor, options),
    vscode.commands.registerCommand('vaultdraw.openLink', openLink),
    vscode.commands.registerCommand('vaultdraw.openAsDrawing', (uri = vscode.window.activeTextEditor?.document.uri) =>
      uri && vscode.commands.executeCommand('vscode.openWith', uri, VIEW)),
    vscode.commands.registerCommand('vaultdraw.openAsMarkdown', () => {
      const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined
      return input?.uri && vscode.commands.executeCommand('vscode.openWith', input.uri, 'default')
    }),
    vscode.commands.registerCommand('vaultdraw.newDrawing', async () => {
      const folder = vscode.workspace.workspaceFolders?.[0]?.uri
      const uri = await vscode.window.showSaveDialog({
        defaultUri: folder && vscode.Uri.joinPath(folder, 'drawing.excalidraw.md'), filters: { Drawing: ['md'] },
      })
      if (!uri) return
      await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(newDrawing()))
      await vscode.commands.executeCommand('vscode.openWith', uri, VIEW)
    }),
    vscode.commands.registerCommand('vaultdraw.newDashboard', async (request?: DashboardRequest) => {
      try {
        const uri = await createDashboard(request)
        if (uri) await vscode.commands.executeCommand('vscode.openWith', uri, VIEW)
      } catch (error) {
        void vscode.window.showErrorMessage(`Vaultdraw: ${(error as Error).message}`)
      }
    }),
    vscode.commands.registerCommand('vaultdraw.refreshDashboard', () => {
      const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined
      const current = input?.uri && editors.get(input.uri.fsPath)
      if (current) return current.send({ kind: 'refreshDashboard' })
      void vscode.window.showInformationMessage('Open a dashboard drawing first.')
    }),
    ...(['png', 'svg'] as const).map(format => vscode.commands.registerCommand(`vaultdraw.export${format === 'png' ? 'Png' : 'Svg'}`, (to?: vscode.Uri) => {
      const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri } | undefined
      const current = input?.uri && editors.get(input.uri.fsPath)
      if (current) return current.export(format, to)
      void vscode.window.showInformationMessage('Open a drawing first.')
    })),
    vscode.commands.registerCommand('vaultdraw.reveal', async (uri: vscode.Uri, id: string) => {
      await vscode.commands.executeCommand('vscode.openWith', uri, VIEW)
      // A freshly opened editor takes the shape once it has loaded.
      for (let i = 0; i < 50 && !editors.has(uri.fsPath); i++) await new Promise(resolve => setTimeout(resolve, 100))
      editors.get(uri.fsPath)?.reveal(id)
    }),
  )
  registerSidebar(context)
  return context.extensionMode === vscode.ExtensionMode.Test ? { ready, editors, readCards } : { ready }
}

async function open(context: vscode.ExtensionContext, document: vscode.TextDocument, panel: vscode.WebviewPanel) {
  const dist = vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview')
  const asset = (name: string) => panel.webview.asWebviewUri(vscode.Uri.joinPath(dist, name)).toString()
  panel.webview.options = { enableScripts: true, localResourceRoots: [dist] }
  const nonce = randomUUID().replace(/-/g, '')
  const origin = panel.webview.cspSource
  panel.webview.html = `<!doctype html><html><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' ${origin} 'wasm-unsafe-eval'; style-src ${origin} 'unsafe-inline'; font-src ${origin} data:; img-src ${origin} data: blob:; connect-src ${origin} data: blob:; worker-src ${origin} blob:;">
<link rel="stylesheet" href="${asset('main.css')}">
<script nonce="${nonce}">window.EXCALIDRAW_ASSET_PATH=${JSON.stringify(asset('') + '/')}</script>
</head><body><div id="root"></div><script nonce="${nonce}" type="module" src="${asset('main.js')}"></script></body></html>`

  const journal = new Journal()
  const root = linkRoot(document.uri)
  let project: Project | undefined
  let notice: string | undefined
  let revision = 0
  let text = document.getText()
  let applying: string | undefined
  let promoting: EdgeRef | undefined
  let replacing: EdgeRef | undefined
  let disposed = false
  let loaded = false
  let wanted: string | undefined
  let queue = Promise.resolve()
  let graphTimer: NodeJS.Timeout | undefined
  // Where an export in progress goes; unset, the user is asked.
  let exportTo: vscode.Uri | undefined

  const post = (message: ToWebview) => { if (!disposed) void panel.webview.postMessage(message) }
  const enqueue = (task: () => Promise<unknown>) => {
    queue = queue.then(async () => { if (!disposed) await task() })
      .catch(error => { void vscode.window.showErrorMessage(`Vaultdraw: ${(error as Error).message}`) })
  }
  const scene = () => readDrawing(document.getText()).scene

  async function sendCards() {
    let links: string[] = []
    try { links = scene().elements.flatMap(e => e.type === 'embeddable' && !e.isDeleted && e.link ? [e.link] : []) } catch { return }
    if (links.length) post({ kind: 'cards', cards: await readCards(links, root, document.uri.fsPath) })
  }

  async function load(keepView = false) {
    revision++
    try {
      if (!isDrawing(document.getText())) throw new Error('it is not an Excalidraw drawing')
      const drawing = readDrawing(document.getText())
      const files = []
      for (const [id, target] of drawing.attachments) {
        const link = parseLink(`[[${target.split('|')[0]}]]`)
        const mimeType = IMAGES[extname(target.split('|')[0]!).toLowerCase()]
        const uri = link?.kind === 'note' && mimeType ? await resolveFile(link, root, document.uri.fsPath) : undefined
        if (uri) files.push({ id, mimeType: mimeType!, dataURL: `data:${mimeType};base64,${Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('base64')}` })
      }
      const formulas = [...drawing.formulas].map(([id, latex]) => ({ id, latex }))
      post({ kind: 'load', revision, scene: drawing.scene, files, formulas, keepView })
      await sendCards()
    } catch (error) {
      post({ kind: 'broken', reason: (error as Error).message })
    }
  }

  async function refreshGraph() {
    // Whatever changes the findings can change what a card shows.
    await sendCards()
    const found = await graphFor(document.uri.fsPath)
    notice = found.notice
    project = found.graph instanceof TgCliProvider ? { graph: found.graph, root: found.root!, drawing: document.uri.fsPath } : undefined
    try {
      const [findings, edges] = await Promise.all([found.graph.findings(), found.graph.edges()])
      post({ kind: 'graph', available: found.graph.available, badges: badges(scene().elements, findings, edges), notice })
    } catch (error) {
      post({ kind: 'graph', available: found.graph.available, badges: [], notice: `tg failed: ${(error as Error).message.split('\n')[0]}` })
    }
  }
  const scheduleGraph = () => {
    clearTimeout(graphTimer)
    graphTimer = setTimeout(() => enqueue(refreshGraph), 400)
  }

  // @tg: implements:: [[requirements#Safe editing]]
  async function applyPatch(patch: DrawingPatch) {
    const before = document.getText()
    const edits = writeDrawing(before, patch).sort((a, b) => b.from - a.from || b.to - a.to)
    if (!edits.length) return
    const after = edits.reduce((out, edit) => out.slice(0, edit.from) + edit.text + out.slice(edit.to), before)
    // One replacement of the changed middle keeps each patch a single undo step.
    let start = 0, end = 0
    while (start < before.length && before[start] === after[start]) start++
    while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++
    const edit = new vscode.WorkspaceEdit()
    edit.replace(document.uri, new vscode.Range(document.positionAt(start), document.positionAt(before.length - end)), after.slice(start, after.length - end))
    applying = after
    try {
      if (!await vscode.workspace.applyEdit(edit)) throw new Error('VS Code rejected the drawing edit')
    } finally {
      applying = undefined
    }
    text = after
    const changed = diffRefs(readDrawing(before).scene.elements, readDrawing(after).scene.elements)
    for (const ref of changed.added) {
      if (promoting && JSON.stringify(ref) === JSON.stringify(promoting)) journal.record(before, after, 'add', ref)
      promoting = undefined
    }
    for (const ref of changed.removed) {
      // Repairing a moved arrow has already dealt with its old edge.
      if (JSON.stringify(ref) === JSON.stringify(replacing)) replacing = undefined
      else await removedRef(ref, before, after)
    }
  }

  /** A promoted arrow was deleted or returned to ink: offer to remove its edge as well. */
  async function removedRef(ref: EdgeRef, before: string, after: string) {
    if (!project) return
    const written = (await project.graph.edges()).some(edge => sameEdge(ref, edge))
    if (!written) return
    const remove = 'Remove the edge too'
    // The first button is the default, so Enter leaves the source alone.
    const answer = await vscode.window.showWarningMessage(`The arrow "${label(ref)}" is gone from the drawing.`,
      { modal: true, detail: `${ref.source} → ${ref.target}\nThe edge is still written in the source.` }, 'Keep the edge', remove)
    if (answer === remove && await changeEdge('unlink', ref, project, true)) journal.record(before, after, 'remove', ref)
  }

  async function promote(id: string, known?: Pick<EdgeRef, 'type' | 'negative'>) {
    if (!project) return
    const ends = arrowEnds(scene().elements, id)
    if (!ends) return void vscode.window.showInformationMessage('Link both shapes the arrow joins first.')
    const from = await nodeId(ends.source, project)
    const to = await nodeId(ends.target, project)
    if (!from || !to) return void vscode.window.showWarningMessage(`Typed Graph does not know ${from ? ends.target : ends.source}.`)
    const relation = known ?? await pickRelation(ends.source, ends.target, from, to, project)
    if (!relation) return
    const ref: EdgeRef = { source: ends.source, type: relation.type, target: ends.target, ...(relation.negative ? { negative: true } : {}) }
    if (!await changeEdge('link', ref, project, true)) return
    promoting = ref
    post({ kind: 'setRef', id, ref })
    scheduleGraph()
  }

  async function repair(id: string) {
    const element = scene().elements.find(e => e.id === id)
    const ref = element && refOf(element)
    if (!ref || !project) return
    const ends = arrowEnds(scene().elements, id)
    const moved = !ends || ends.source !== ref.source || ends.target !== ref.target
    const update = moved ? 'Update the edge to match the arrow' : 'Write the edge again'
    const ink = 'Return the arrow to plain ink'
    const choice = await vscode.window.showQuickPick([...(ends ? [update] : []), ink], { title: `${ref.source} ${label(ref)} ${ref.target}` })
    if (choice === ink) post({ kind: 'setRef', id, ref: null })
    else if (choice && !moved) { if (await changeEdge('link', ref, project, true)) scheduleGraph() }
    else if (choice) {
      // The old edge goes first; if it cannot be removed, the user is told and the new one is still offered.
      const stillThere = (await project.graph.edges()).some(edge => sameEdge(ref, edge))
      if (stillThere) await changeEdge('unlink', ref, project, true)
      replacing = ref
      await promote(id, ref)
    }
  }

  /** Runs the drawing's query again; only when asked, and as one undo step. */
  // @tg: implements:: [[requirements#Living dashboards]]
  async function refreshDashboard() {
    const state = dashboardOf(scene().elements)
    if (!state) return void vscode.window.showInformationMessage('This drawing is not a dashboard.')
    const result = await queryGraph(document.uri.fsPath, state.query)
    const patch = refreshPatch(scene().elements, state.query, '', result)
    if (patch.elements.length) {
      await applyPatch(patch)
      await load()
      scheduleGraph()
    }
    vscode.window.setStatusBarMessage(patch.elements.length ? 'Vaultdraw: dashboard refreshed' : 'Vaultdraw: dashboard is up to date', 4000)
  }

  // @tg: implements:: [[requirements#Images]]
  // @tg: implements:: [[requirements#Formulas]]
  async function saveImages(images: readonly Image[]) {
    const { attachments, formulas } = readDrawing(document.getText())
    const saved: ({ id: string; target: string } | { id: string; latex: string })[] = []
    for (const image of images) {
      if (attachments.has(image.id) || formulas.has(image.id)) continue
      // A formula is kept as its LaTeX, never as a file.
      const source = latexOf(image.dataURL)
      if (source !== undefined) {
        const latex = /^[\w-]{1,64}$/.test(image.id) ? oneLine(source) : undefined
        if (latex) {
          saved.push({ id: image.id, latex })
          continue
        }
        // A formula pasted from elsewhere may not fit on one line. Keep its picture rather than lose it.
        void vscode.window.showWarningMessage('Vaultdraw cannot keep that formula on one line, so it is saved as a picture.')
      }
      const bytes = /^[\w-]{1,64}$/.test(image.id) ? decodeImage(image.dataURL, image.mimeType) : undefined
      if (!bytes) {
        void vscode.window.showWarningMessage(`Vaultdraw cannot keep a picture of type ${image.mimeType}.`)
        continue
      }
      const folder = vscode.Uri.file(attachmentFolder(document.uri.fsPath))
      await vscode.workspace.fs.createDirectory(folder)
      const name = imageName(image.id, image.mimeType, new Date())
      const uri = vscode.Uri.joinPath(folder, name)
      // Never write over a file that is already there.
      if (!await vscode.workspace.fs.stat(uri).then(() => true, () => false)) await vscode.workspace.fs.writeFile(uri, bytes)
      saved.push({ id: image.id, target: name })
    }
    return saved
  }

  async function saveExport(format: Format, data?: string, error?: string) {
    if (!data) throw new Error(`Export failed: ${error}`)
    const uri = exportTo ?? await vscode.window.showSaveDialog({
      defaultUri: vscode.Uri.file(document.uri.fsPath.replace(/(\.excalidraw)?\.md$/, '') + '.' + format), filters: { [format.toUpperCase()]: [format] },
    })
    exportTo = undefined
    if (!uri) return
    await vscode.workspace.fs.writeFile(uri, format === 'svg' ? new TextEncoder().encode(data) : Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'))
    vscode.window.setStatusBarMessage(`Vaultdraw: exported ${basename(uri.fsPath)}`, 4000)
  }

  async function receive(message: FromWebview) {
    switch (message.kind) {
      case 'ready':
        ready.add(document.uri.fsPath)
        await load()
        loaded = true
        if (wanted) post({ kind: 'reveal', id: wanted })
        scheduleGraph()
        break
      case 'patch':
        if (message.revision !== revision) break
        // The pictures are on disk before the drawing names them.
        await applyPatch({ ...message.patch, attachments: await saveImages(message.images ?? []) })
        scheduleGraph()
        break
      case 'open': await openLink(message.link, root, document.uri.fsPath); break
      case 'linkShape': {
        const link = await pickLink(root)
        if (link) post({ kind: 'setLink', id: message.id, link })
        break
      }
      case 'promote': await promote(message.id); break
      case 'repair': await repair(message.id); break
      case 'refreshDashboard': await refreshDashboard(); break
      case 'card': case 'box':
        await applyPatch((message.kind === 'card' ? toCard : toBox)(scene().elements, message.id))
        await load(true)
        scheduleGraph()
        break
      case 'exported': await saveExport(message.format, message.data, message.error); break
      case 'save': await document.save(); break
      case 'undo': case 'redo': if (panel.active) await vscode.commands.executeCommand(message.kind); break
    }
  }

  const subscriptions = [
    panel.webview.onDidReceiveMessage((message: unknown) => { if (isFromWebview(message)) enqueue(() => receive(message)) }),
    vscode.workspace.onDidChangeTextDocument(event => {
      if (event.document !== document || !event.contentChanges.length) return
      const next = document.getText()
      if (next === applying) return
      const replay = event.reason ? journal.replay(text, next) : []
      text = next
      // Show the new state at once; graph writes follow in order.
      void load(true)
      scheduleGraph()
      for (const { op, ref } of replay) enqueue(async () => {
        if (project) await changeEdge(op === 'add' ? 'link' : 'unlink', ref, project, false)
        scheduleGraph()
      })
    }),
    // Saving notes or code can change findings.
    vscode.workspace.onDidSaveTextDocument(scheduleGraph),
    vscode.window.onDidChangeActiveColorTheme(() => void load()),
  ]
  editors.set(document.uri.fsPath, {
    reveal: id => { if (loaded) post({ kind: 'reveal', id }); else wanted = id },
    // @tg: implements:: [[requirements#Export]]
    export: async (format, to) => {
      exportTo = to
      enqueue(async () => {
        await sendCards()
        post({ kind: 'export', format })
      })
      await queue
    },
    send: message => { enqueue(() => receive({ revision, ...message } as unknown as FromWebview)); return queue },
  })
  panel.onDidDispose(() => {
    editors.delete(document.uri.fsPath)
    disposed = true
    clearTimeout(graphTimer)
    for (const subscription of subscriptions) subscription.dispose()
  })
}
