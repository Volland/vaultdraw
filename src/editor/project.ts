import * as vscode from 'vscode'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { NullProvider, TgCliProvider, type Run } from '../graph/provider.ts'

/** The nearest folder above the drawing that holds a Typed Graph docs folder. */
export function tgRoot(file: string): string | undefined {
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    if (['tg.md', 'lat.md', '.tg'].some(name => existsSync(join(dir, name)))) return dir
    if (dir === dirname(dir)) return
  }
}

export const linkRoot = (uri: vscode.Uri) =>
  tgRoot(uri.fsPath) ?? vscode.workspace.getWorkspaceFolder(uri)?.uri.fsPath ?? dirname(uri.fsPath)

function command(): string {
  const set = vscode.workspace.getConfiguration('vaultdraw').get<string>('tgPath', 'tg')
  // Editors started from the desktop often lack the user's shell PATH.
  const local = join(homedir(), '.local', 'bin', 'tg')
  return set === 'tg' && existsSync(local) ? local : set
}

const runIn = (cwd: string): Run => args => new Promise((resolve, reject) => {
  execFile(command(), args, { cwd, timeout: 30_000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1' } },
    (error, stdout, stderr) => {
      if (error && typeof error.code !== 'number') reject(error)
      else resolve({ code: error ? error.code as number : 0, stdout, stderr })
    })
})

export async function graphFor(file: string): Promise<{ graph: TgCliProvider | NullProvider; root?: string; notice?: string }> {
  const root = tgRoot(file)
  if (!root) return { graph: new NullProvider() }
  if (!vscode.workspace.isTrusted) return { graph: new NullProvider(), notice: 'Trust this workspace to use Typed Graph' }
  const run = runIn(root)
  try {
    if ((await run(['--version'])).code !== 0) throw new Error()
    return { graph: new TgCliProvider(run), root }
  } catch {
    return { graph: new NullProvider(), notice: 'tg was not found: graph features are off' }
  }
}
