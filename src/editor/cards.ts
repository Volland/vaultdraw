import * as vscode from 'vscode'
import { basename } from 'node:path'
import { parseLink, sectionText, splitMermaid, type Link } from '../links/links.ts'
import type { Card, Part } from '../webview/protocol.ts'
import { findSymbol, resolveFile } from './links.ts'

const LINES = 300
const clip = (text: string) => {
  const lines = text.split('\n')
  return lines.length > LINES ? lines.slice(0, LINES).join('\n') + '\n…' : text
}

async function codeText(document: vscode.TextDocument, link: Extract<Link, { kind: 'code' }>): Promise<string | undefined> {
  if (!link.symbol.length) return document.getText()
  const { hit, line } = await findSymbol(document, link.symbol)
  if (hit) return document.getText(new vscode.Range(hit.range.start.line, 0, hit.range.end.line + 1, 0))
  // Without a language server, show what follows the name.
  if (line >= 0) return document.getText(new vscode.Range(line, 0, line + 40, 0))
}

async function content(text: string, root: string, from: string): Promise<Card> {
  const link = parseLink(text)
  if (!link || link.kind === 'web') return { title: text, missing: 'Web pages are not embedded.' }
  const title = [basename(link.path), ...(link.kind === 'code' ? link.symbol : link.heading.slice(-1))].join(' › ')
  const uri = await resolveFile(link, root, from)
  if (!uri) return { title, missing: `Nothing found for ${text}` }
  if (link.kind === 'note' && (!uri.path.endsWith('.md') || uri.path.endsWith('.excalidraw.md'))) return { title, missing: 'Only notes and code are shown here.' }
  // An open document holds unsaved changes, which the card should show too.
  const document = await vscode.workspace.openTextDocument(uri)
  if (link.kind === 'code') {
    const code = await codeText(document, link)
    return code === undefined ? { title, missing: `${basename(uri.fsPath)} has no ${text}` } : { title, code: clip(code.trimEnd()) }
  }
  const section = sectionText(document.getText(), link.heading)
  if (section === undefined) return { title, missing: `${basename(uri.fsPath)} has no ${text}` }
  const source = clip(section)
  const parts = await Promise.all(splitMermaid(source).map(async (block): Promise<Part> => {
    if ('mermaid' in block) return block
    const html = await vscode.commands.executeCommand<string>('markdown.api.render', block.markdown).then(out => out, () => undefined)
    return html ? { html } : { code: block.markdown }
  }))
  return { title, parts }
}

/** What each link of a drawing's cards currently holds. */
// @tg: implements:: [[requirements#Cards]]
export async function readCards(links: string[], root: string, from: string): Promise<Record<string, Card>> {
  return Object.fromEntries(await Promise.all([...new Set(links)].map(async link =>
    [link, await content(link, root, from).catch(error => ({ title: link, missing: (error as Error).message }))] as const)))
}
