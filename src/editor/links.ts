import * as vscode from 'vscode'
import { basename, dirname, join, relative } from 'node:path'
import { findHeadingLine, parseLink, type Link } from '../links/links.ts'

export const EXCLUDE = '**/{node_modules,.git,dist,build,target}/**'
const exists = async (path: string) => {
  try { await vscode.workspace.fs.stat(vscode.Uri.file(path)); return true } catch { return false }
}
const read = async (uri: vscode.Uri) => new TextDecoder().decode(await vscode.workspace.fs.readFile(uri))

export async function resolveFile(link: Exclude<Link, { kind: 'web' }>, root: string, from: string): Promise<vscode.Uri | undefined> {
  const names = link.kind === 'code' ? [link.path] : [link.path + '.md', link.path]
  const folders = link.kind === 'code' ? [root] : [dirname(from), join(root, 'tg.md'), join(root, 'lat.md'), root]
  for (const folder of folders) for (const name of names) {
    if (await exists(join(folder, name))) return vscode.Uri.file(join(folder, name))
  }
  if (link.kind === 'code' || /[*?{}[\]]/.test(link.path)) return
  for (const name of names) {
    const [found] = await vscode.workspace.findFiles(new vscode.RelativePattern(root, '**/' + name), EXCLUDE, 1)
    if (found) return found
  }
}

async function symbolsOf(uri: vscode.Uri): Promise<vscode.DocumentSymbol[]> {
  return await vscode.commands.executeCommand<vscode.DocumentSymbol[]>('vscode.executeDocumentSymbolProvider', uri) ?? []
}

export async function findSymbol(document: vscode.TextDocument, path: string[]) {
  let level = await symbolsOf(document.uri), hit: vscode.DocumentSymbol | undefined
  for (const name of path) {
    hit = level.find(symbol => symbol.name === name || symbol.name.startsWith(name + '('))
    level = hit?.children ?? []
  }
  // Without a language server, look for the last name as a word.
  const word = new RegExp(`\\b${path.at(-1)!.replace(/\W/g, '\\$&')}\\b`)
  return { hit, line: hit?.selectionRange.start.line ?? document.getText().split('\n').findIndex(l => word.test(l)) }
}

// @tg: implements:: [[requirements#Shape links]]
export async function openLink(text: string, root: string, from: string): Promise<void> {
  const link = parseLink(text)
  if (!link) return void vscode.window.showWarningMessage(`Vaultdraw can't open ${text}`)
  if (link.kind === 'web') return void vscode.env.openExternal(vscode.Uri.parse(link.url))
  const uri = await resolveFile(link, root, from)
  if (!uri) return void vscode.window.showWarningMessage(`Nothing found for ${text}`)
  if (link.kind === 'note' && !uri.path.endsWith('.md')) return void vscode.commands.executeCommand('vscode.open', uri)
  const document = await vscode.workspace.openTextDocument(uri)
  let line: number | undefined
  if (link.kind === 'note') {
    line = link.heading.length ? findHeadingLine(document.getText(), link.heading) : 0
  } else if (link.symbol.length) {
    line = (await findSymbol(document, link.symbol)).line
  } else line = 0
  if (line === undefined || line < 0) void vscode.window.showWarningMessage(`${basename(uri.fsPath)} has no ${text}`)
  const position = new vscode.Position(Math.max(line ?? 0, 0), 0)
  await vscode.window.showTextDocument(document, { selection: new vscode.Range(position, position), viewColumn: vscode.ViewColumn.Beside })
}

type Pick = vscode.QuickPickItem & { link?: string }

export async function pickLink(root: string): Promise<string | undefined> {
  const files = await vscode.workspace.findFiles(new vscode.RelativePattern(root, '**/*.md'), EXCLUDE, 2000)
  const items: Pick[] = [{ label: '$(symbol-method) Code symbol…' }]
  for (const uri of files) {
    if (uri.path.endsWith('.excalidraw.md')) continue
    const name = basename(uri.fsPath, '.md')
    const path = relative(root, uri.fsPath).replace(/\\/g, '/').replace(/\.md$/, '')
    // Use the bare name unless two files share it.
    const short = files.filter(other => basename(other.fsPath, '.md') === name).length === 1 ? name : path
    items.push({ label: name, description: path, link: `[[${short}]]` })
    for (const match of (await read(uri)).replace(/^(```|~~~)[\s\S]*?^\1/gm, '').matchAll(/^#{2,6}\s+(.+?)\s*$/gm)) {
      items.push({ label: `${name} # ${match[1]}`, description: path, link: `[[${short}#${match[1]}]]` })
    }
  }
  const choice = await vscode.window.showQuickPick(items, { title: 'Link shape to', matchOnDescription: true })
  if (!choice || choice.link) return choice?.link

  const code = await vscode.workspace.findFiles(new vscode.RelativePattern(root,
    '**/*.{ts,tsx,js,jsx,mjs,py,rs,go,java,kt,swift,c,h,cpp,cs,rb,php}'), EXCLUDE, 5000)
  const file = await vscode.window.showQuickPick(code.map(uri => ({ label: relative(root, uri.fsPath).replace(/\\/g, '/'), uri })), { title: 'Code file' })
  if (!file) return
  const symbols: Pick[] = [{ label: '(whole file)', link: `[[${file.label}]]` }]
  const walk = (list: vscode.DocumentSymbol[], path: string[]) => {
    for (const symbol of list) {
      const next = [...path, symbol.name.replace(/\(.*$/, '')]
      symbols.push({ label: next.join('.'), link: `[[${file.label}#${next.join('#')}]]` })
      walk(symbol.children, next)
    }
  }
  walk(await symbolsOf(file.uri), [])
  return (await vscode.window.showQuickPick(symbols, { title: 'Symbol' }))?.link
}
