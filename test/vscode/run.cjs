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

  // The left tab reads the same workspace.
  const view = id => vscode.commands.executeCommand('vaultdraw.viewItems', id)
  const labels = list => list.map(item => item.label)
  assert.deepEqual(labels(await view('drawings')), ['a'])
  const problems = (await view('issues')).find(item => item.label === 'a')
  assert.ok(labels(problems.children).includes('Nothing found for [[auth#Token expiry]]'), 'a link to nothing is not listed')
  const own = await view('links')
  assert.deepEqual(labels(own), ['Links', 'Typed edges'])
  assert.equal(document.isDirty, false, 'the left tab made the drawing dirty')

  // What the webview would send: move a shape, save, undo.
  const editor = api.editors.get(uri.fsPath)
  await vscode.commands.executeCommand('vaultdraw.reveal', uri, 'p1boxA')
  await editor.send({ kind: 'patch', patch: { elements: [{ id: 'p1boxA', fields: { x: 40 } }] } })
  assert.equal(document.isDirty, true, 'an edit did not dirty the drawing')
  const drawn = text => text.slice(0, text.indexOf('## Drawing'))
  assert.equal(drawn(document.getText()), drawn(before), 'moving a shape touched other sections')
  await vscode.commands.executeCommand('undo')
  await wait(500)
  assert.equal(document.getText(), before, 'undo did not restore the drawing')
  await editor.send({ kind: 'patch', patch: { elements: [{ id: 'p1boxA', fields: { x: 40 } }] } })
  await wait(200)
  await editor.send({ kind: 'save' })
  assert.equal(document.isDirty, false)
  assert.equal(fs.readFileSync(uri.fsPath, 'utf8'), document.getText())

  // A change on disk, as from Obsidian, is loaded and not overwritten.
  const external = fs.readFileSync(uri.fsPath, 'utf8').replace('tags: [excalidraw]', 'tags: [excalidraw, outside]')
  fs.writeFileSync(uri.fsPath, external)
  for (let i = 0; i < 100 && document.getText() !== external; i++) await wait(100)
  await wait(2000)
  assert.equal(document.getText(), external, 'an outside change was not loaded')
  assert.equal(document.isDirty, false)
  assert.equal(fs.readFileSync(uri.fsPath, 'utf8'), external, 'an outside change was overwritten')

  const markdown = vscode.Uri.joinPath(root, 'note.md')
  await vscode.commands.executeCommand('vscode.open', markdown)
  await wait(500)
  assert.ok(!vscode.window.tabGroups.activeTabGroup.activeTab.input.viewType, 'an ordinary note opened in Vaultdraw')
  assert.deepEqual(await view('links'), [])
  await vscode.commands.executeCommand('vscode.open', vscode.Uri.joinPath(root, 'src/server.ts'))
  await wait(500)
  assert.deepEqual(labels(await view('appearsIn')), ['a'])
  console.log('VAULTDRAW EXTENSION TEST PASSED')
}
