// Runs inside VS Code: open a drawing, check the webview starts and that opening changes nothing.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vscode = require('vscode')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

exports.run = async () => {
  const root = vscode.workspace.workspaceFolders[0].uri
  const uri = vscode.Uri.joinPath(root, 'a.excalidraw.md')
  const before = fs.readFileSync(uri.fsPath, 'utf8')
  const api = await vscode.extensions.getExtension('pavlyshyn.vaultdraw').activate()

  await vscode.commands.executeCommand('vscode.open', uri)
  for (let i = 0; i < 100 && !api.ready.has(uri.fsPath); i++) await wait(100)
  assert.ok(api.ready.has(uri.fsPath), 'the webview never reported ready')
  await wait(3000)

  const tab = vscode.window.tabGroups.activeTabGroup.activeTab
  assert.equal(tab.input.viewType, 'vaultdraw.drawing')
  const document = await vscode.workspace.openTextDocument(uri)
  assert.equal(document.isDirty, false, 'opening made the drawing dirty')
  assert.equal(document.getText(), before)

  const markdown = vscode.Uri.joinPath(root, 'note.md')
  await vscode.commands.executeCommand('vscode.open', markdown)
  await wait(500)
  assert.ok(!vscode.window.tabGroups.activeTabGroup.activeTab.input.viewType, 'an ordinary note opened in Vaultdraw')
  console.log('VAULTDRAW EXTENSION TEST PASSED')
}
