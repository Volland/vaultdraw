// Runs inside VS Code: open a drawing, check the webview starts and that opening changes nothing.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vscode = require('vscode')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// Undo and redo go to whatever text box has focus, such as a chat panel that loaded late.
const history = async command => {
  await vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup')
  await vscode.commands.executeCommand(command)
}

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
  await history('undo')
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
  // A dashboard is generated from a query and refreshed in place.
  const project = vscode.Uri.joinPath(root, 'proj')
  const board = vscode.Uri.joinPath(project, 'tg.md', 'why.excalidraw.md')
  const query = 'MATCH (a:Decision)-[r:motivated_by]->(b) RETURN a, r, b'
  await vscode.commands.executeCommand('vaultdraw.newDashboard', { uri: board, title: 'Why', query })
  for (let i = 0; i < 100 && !api.ready.has(board.fsPath); i++) await wait(100)
  assert.ok(api.ready.has(board.fsPath), 'the dashboard did not open')
  await wait(3000)
  const dashboard = await vscode.workspace.openTextDocument(board)
  assert.equal(dashboard.isDirty, false, 'opening the dashboard made it dirty')
  const elements = () => JSON.parse(dashboard.getText().match(/```json\n([\s\S]*?)\n```/)[1]).elements
  const boxes = () => elements().filter(e => e.customData?.vaultdraw?.node)
  assert.equal(boxes().length, 2)
  const dashboardEditor = api.editors.get(board.fsPath)
  const moved = boxes()[0].id
  await dashboardEditor.send({ kind: 'patch', patch: { elements: [{ id: moved, fields: { x: 512 } }] } })

  const note = vscode.Uri.joinPath(project, 'tg.md', 'dec.md')
  fs.appendFileSync(note.fsPath, '\n## Rotating tokens\n\nThey rotate.\n\n- motivated_by:: [[rules#Session limit]]\n')
  await wait(500)
  await dashboardEditor.send({ kind: 'refreshDashboard' })
  assert.equal(boxes().length, 3, 'refresh did not add the new node')
  assert.equal(boxes().find(e => e.id === moved).x, 512, 'refresh moved a box the user had placed')
  await history('undo')
  await wait(500)
  assert.equal(boxes().length, 2, 'one undo did not take the refresh back')
  await history('redo')
  await wait(500)
  await dashboardEditor.send({ kind: 'save' })
  assert.equal(boxes().length, 3)

  // A box becomes a card holding only its link, in one undo step.
  const target = boxes().find(e => e.id === moved)
  const beforeCard = dashboard.getText()
  await dashboardEditor.send({ kind: 'card', id: moved })
  assert.equal(elements().find(e => e.id === moved).type, 'embeddable')
  await history('undo')
  await wait(500)
  assert.equal(dashboard.getText(), beforeCard, 'one undo did not take the card back')
  const cards = await api.readCards([target.link, '[[tg.md/dec#Nope]]'], project.fsPath, board.fsPath)
  const [section, gone] = Object.values(cards)
  assert.match(section.parts?.[0]?.html ?? '', /<h2/, 'a note card has no rendered section')
  const listen = await api.readCards(['[[src/server.ts#App#listen]]'], root.fsPath, uri.fsPath)
  assert.equal(Object.values(listen)[0].code, '  listen() {}')
  assert.ok(gone.missing)
  // A picture is written beside the drawing and embedded by name.
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpVpQAAAABJRU5ErkJggg=='
  const fileId = 'c'.repeat(40)
  await dashboardEditor.send({ kind: 'patch', patch: { elements: [{ id: 'picture1', fields: {
    type: 'image', fileId, x: 0, y: -200, width: 80, height: 80, angle: 0, status: 'saved', scale: [1, 1], strokeColor: 'transparent',
    backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [],
    frameId: null, roundness: null, seed: 1, version: 1, versionNonce: 1, isDeleted: false, boundElements: [], updated: 1, link: null, locked: false,
  } }] }, images: [{ id: fileId, mimeType: 'image/png', dataURL: 'data:image/png;base64,' + png }] })
  const name = dashboard.getText().match(/c{40}: \[\[(.+?)\]\]/)?.[1]
  assert.ok(name, 'the picture is not listed under Embedded Files')
  assert.equal(fs.readFileSync(vscode.Uri.joinPath(project, 'tg.md', name).fsPath).toString('base64'), png)
  // Undo takes the shape and its embed line back and leaves the file; redo restores both.
  await history('undo')
  await wait(1000)
  assert.ok(!dashboard.getText().includes(name) && !dashboard.getText().includes('picture1'), 'undo left the picture in the drawing')
  assert.ok(fs.existsSync(vscode.Uri.joinPath(project, 'tg.md', name).fsPath))
  await history('redo')
  await wait(1000)
  assert.ok(dashboard.getText().includes(`${fileId}: [[${name}]]`), 'redo did not bring the picture back')

  // A formula is kept as its LaTeX; no file is written for it.
  const formulaId = 'd'.repeat(40)
  const files = () => fs.readdirSync(vscode.Uri.joinPath(project, 'tg.md').fsPath).sort()
  const filesBefore = files()
  const sent = '<svg xmlns="http://www.w3.org/2000/svg" data-latex="x%5E2" width="20" height="20"/>'
  await dashboardEditor.send({ kind: 'patch', patch: { elements: [{ id: 'formula1', fields: {
    type: 'image', fileId: formulaId, x: 200, y: -200, width: 40, height: 40, angle: 0, status: 'saved', scale: [1, 1], strokeColor: 'transparent',
    backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [],
    frameId: null, roundness: null, seed: 2, version: 1, versionNonce: 2, isDeleted: false, boundElements: [], updated: 2, link: null, locked: false,
  } }] }, images: [{ id: formulaId, mimeType: 'image/svg+xml', dataURL: 'data:image/svg+xml;base64,' + Buffer.from(sent).toString('base64') }] })
  const line = `${formulaId}: $$x^2$$`
  assert.ok(dashboard.getText().includes(line), 'the formula line was not written')
  assert.deepEqual(files(), filesBefore, 'a file was written for a formula')
  await history('undo')
  await wait(1000)
  assert.ok(!dashboard.getText().includes(line) && !dashboard.getText().includes('formula1'), 'undo left the formula')
  await history('redo')
  await wait(1000)
  assert.ok(dashboard.getText().includes(line), 'redo did not bring the formula back')

  // Export needs the real webview: a card, a picture and a formula in both formats.
  await dashboardEditor.send({ kind: 'card', id: moved })
  await dashboardEditor.send({ kind: 'save' })
  await wait(2000)
  await vscode.commands.executeCommand('vscode.openWith', board, 'vaultdraw.drawing')
  await wait(1000)
  for (const [command, format] of [['vaultdraw.exportSvg', 'svg'], ['vaultdraw.exportPng', 'png']]) {
    const out = vscode.Uri.joinPath(root, 'out.' + format)
    await vscode.commands.executeCommand(command, out)
    for (let i = 0; i < 100 && !fs.existsSync(out.fsPath); i++) await wait(100)
    assert.ok(fs.existsSync(out.fsPath), `no ${format} was exported`)
    const bytes = fs.readFileSync(out.fsPath)
    if (format === 'svg') {
      assert.match(bytes.toString(), /<foreignObject[\s\S]*class="card"[\s\S]*<\/foreignObject>/)
      // Drawn by the webview from the line in the file, so MathJax works under its content policy.
      const drawn = [...bytes.toString().matchAll(/data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/g)].map(m => Buffer.from(m[1], 'base64').toString())
      const formula = drawn.find(svg => svg.includes('data-latex="x%5E2"'))
      assert.ok(formula, 'the export has no formula')
      assert.match(formula, /<path/, 'the formula was not typeset')
    } else assert.equal(bytes.subarray(1, 4).toString(), 'PNG')
    if (process.env.VAULTDRAW_KEEP) fs.copyFileSync(out.fsPath, `${process.env.VAULTDRAW_KEEP}/out.${format}`)
  }
  if (process.env.VAULTDRAW_KEEP) {
    for (const file of ['why.excalidraw.md', 'dec.md', 'rules.md', name]) fs.copyFileSync(vscode.Uri.joinPath(project, 'tg.md', file).fsPath, `${process.env.VAULTDRAW_KEEP}/${file}`)
  }
  console.log('VAULTDRAW EXTENSION TEST PASSED')
}
