import * as vscode from 'vscode'
import { join, relative } from 'node:path'
import { TgCliProvider, type LinkPreview } from '../graph/provider.ts'
import { allowedRelations, label, type EdgeRef } from '../graph/model.ts'
import { parseLink, sameTarget } from '../links/links.ts'
import { resolveFile } from './links.ts'

export type Project = { graph: TgCliProvider; root: string; drawing: string }

/** The id tg uses for what a drawing link points at. */
export async function nodeId(link: string, { graph, root, drawing }: Project): Promise<string | undefined> {
  const parsed = parseLink(link)
  if (!parsed || parsed.kind === 'web') return
  if (parsed.kind === 'code') {
    const uri = await resolveFile(parsed, root, drawing)
    return uri && [relative(root, uri.fsPath).replace(/\\/g, '/'), ...parsed.symbol].join('#')
  }
  const found = (await graph.locate(link.slice(2, -2).split('|')[0]!)).filter(section => sameTarget(link, section.id))
  if (found.length === 1) return found[0]!.id
}

async function typesOf(link: string, id: string, { graph }: Project): Promise<string[]> {
  return parseLink(link)?.kind === 'code' ? ['CodeSymbol', 'CodeFile'] : graph.types(id)
}

export async function pickRelation(source: string, target: string, from: string, to: string, project: Project): Promise<Pick<EdgeRef, 'type' | 'negative'> | undefined> {
  const ontology = await project.graph.edgeTypes().catch(() => [])
  const fitting = allowedRelations(ontology, await typesOf(source, from, project), await typesOf(target, to, project))
  const used = ontology.length ? [] : [...new Set((await project.graph.edges()).map(edge => edge.type))]
  const free = '$(edit) Type a relation…'
  const offered = ontology.length ? fitting : [...new Set(used)]
  const choose = async (negative: boolean) => {
    const negate = '$(remove) Negate a relation…'
    const choice = await vscode.window.showQuickPick([...offered, ...(ontology.length ? [] : [free]), ...(!negative && (offered.length || !ontology.length) ? [negate] : [])], {
      title: `${negative ? 'Negated relation' : 'Relation'}: ${source} → ${target}`,
      placeHolder: ontology.length && !fitting.length ? 'No relation in your ontology fits these two ends' : undefined,
    })
    if (choice === negate) return choose(true)
    const type = choice === free ? await vscode.window.showInputBox({ title: 'Relation name', validateInput: v => /^[a-z_]*$/.test(v) ? undefined : 'Use a-z and _' }) : choice
    return type ? { type, ...(negative ? { negative: true } : {}) } : undefined
  }
  return choose(false)
}

const dirtyFile = (root: string, preview: LinkPreview) => preview.files.find(file =>
  vscode.workspace.textDocuments.some(doc => doc.isDirty && doc.uri.fsPath === join(root, file.path)))

// @tg: implements:: [[requirements#Typed edges from arrows]] {confidence: partial, note: "code arrows and removal need a tg with unlink"}
/**
 * Previews and writes one edge line. Returns false when nothing was written and the edge is not there.
 * `confirm` shows the change first; undo and redo pass false because the user already approved it.
 */
export async function changeEdge(op: 'link' | 'unlink', ref: EdgeRef, project: Project, confirm: boolean): Promise<boolean> {
  const { graph, root } = project
  const from = await nodeId(ref.source, project), to = await nodeId(ref.target, project)
  if (!from || !to) {
    void vscode.window.showWarningMessage(`Typed Graph does not know ${from ? ref.target : ref.source}, so the edge was left alone.`)
    return false
  }
  const fromCode = parseLink(ref.source)?.kind === 'code'
  const line = `${fromCode ? '// @tg: ' : '- '}${label(ref)}:: ${ref.target}`
  const manual = async (reason: string) => {
    const action = await vscode.window.showWarningMessage(`${reason} The line is: ${line}`, 'Copy line', 'Open source')
    if (action === 'Copy line') await vscode.env.clipboard.writeText(line)
    if (action) await vscode.commands.executeCommand('vaultdraw.openLink', ref.source, root, project.drawing)
    return false
  }
  if (op === 'unlink' && !await graph.supports('unlink')) return manual('This version of tg cannot remove edges.')
  let preview: LinkPreview
  try {
    preview = await graph[op](from, ref.type, to, undefined, ref.negative)
  } catch (error) {
    return manual(`tg refused: ${(error as Error).message}.${fromCode && op === 'link' ? ' Writing code comments needs a newer tg.' : ''}`)
  }
  if (preview.noop) return true
  if (preview.findings.length) return manual(`tg refused: ${preview.findings[0]!.message}.`)
  const unsaved = dirtyFile(root, preview)
  if (unsaved) return manual(`${unsaved.path} has unsaved changes, so it was left alone.`)
  if (confirm) {
    const action = op === 'link' ? 'Write edge' : 'Remove edge'
    const detail = preview.files.map(file => `${file.path}\n${file.diff}`).join('\n\n')
    if (await vscode.window.showInformationMessage(`${action}?`, { modal: true, detail }, action) !== action) return false
  }
  try {
    await graph[op](from, ref.type, to, preview.files[0]!.base, ref.negative)
  } catch (error) {
    return manual(`tg did not write: ${(error as Error).message}.`)
  }
  return true
}
