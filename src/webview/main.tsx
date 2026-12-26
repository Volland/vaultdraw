import { CaptureUpdateAction, Excalidraw } from '@zsviczian/excalidraw'
import '@zsviczian/excalidraw/index.css'
import type { ExcalidrawImperativeAPI } from '@zsviczian/excalidraw/types'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createSceneDiff } from '../format/scene.ts'
import type { Element } from '../format/format.ts'
import { arrowEnds, dashboardOf, label, refOf, type Badge } from '../graph/model.ts'
import { NEGATIVE } from '../graph/style.ts'
import { VERSION, type Card as Content, type FromWebview, type ToWebview } from './protocol.ts'
import { cardable } from '../links/links.ts'
import { newImages } from '../links/pictures.ts'
import { Card } from './card.tsx'
import { MermaidPanel } from './mermaid.tsx'
import { formulaFile } from './formula.ts'
import { FormulaPanel } from './formula-panel.tsx'
import { toPng, toSvg } from './export.ts'
import { PICTURES, pictureShapes } from './insert.ts'
import './main.css'

declare function acquireVsCodeApi(): { postMessage(message: unknown): void }
const bridge = acquireVsCodeApi()
const post = (message: FromWebview) => bridge.postMessage({ ...message, v: VERSION })

type Load = Extract<ToWebview, { kind: 'load' }>
type View = { scrollX: number; scrollY: number; zoom: number; selected: string[] }

// Only notes and code are drawn; a web page stays a plain placeholder.
const embeds = (link: string) => cardable(link)

function App() {
  const [cards, setCards] = useState<Record<string, Content>>({})
  const [mermaid, setMermaid] = useState(false)
  const [formula, setFormula] = useState(false)
  // The pictures of the drawing's formulas, drawn after each load.
  const formulas = useRef<Promise<Awaited<ReturnType<typeof formulaFile>>[]>>(Promise.resolve([]))
  const [doc, setDoc] = useState<Load>()
  const [broken, setBroken] = useState<string>()
  const [graph, setGraph] = useState<{ available: boolean; badges: Badge[]; notice?: string }>({ available: false, badges: [] })
  const [view, setView] = useState<View>({ scrollX: 0, scrollY: 0, zoom: 1, selected: [] })
  const [, redraw] = useState(0)
  const api = useRef<ExcalidrawImperativeAPI | null>(null)
  const shown = useRef<Record<string, Content>>({})
  const state = useRef({ revision: 0, baseline: [] as Element[], diff: createSceneDiff([]), touched: false, timer: 0, pressed: false, fitted: -1, saved: new Set<string>() })

  // Excalidraw mutates elements in place, so every comparison works on copies.
  const capture = (): Element[] => JSON.parse(JSON.stringify(api.current?.getSceneElementsIncludingDeleted() ?? []))

  function flush() {
    const s = state.current
    clearTimeout(s.timer)
    if (!api.current || !s.touched) return
    const known = new Set(s.baseline.map(element => element.id))
    const next = capture().filter(element => known.has(element.id) || !element.isDeleted)
    const patch = s.diff(s.baseline, next)
    s.baseline = next
    s.touched = false
    const images = newImages(next, api.current.getFiles() as any, s.saved)
    for (const image of images) s.saved.add(image.id)
    if (patch.elements.length || patch.order || images.length) post({ kind: 'patch', revision: s.revision, patch, ...(images.length ? { images } : {}) })
  }

  function schedule() {
    const s = state.current
    clearTimeout(s.timer)
    s.timer = window.setTimeout(() => s.pressed ? schedule() : flush(), 300)
  }

  // Loading and font measurement adjust elements on their own. Taking the baseline at the moment of the
  // first user action leaves those out, so opening a drawing never writes to it.
  function touch() {
    const s = state.current
    if (!api.current) return
    if (!s.touched) s.baseline = capture()
    s.touched = true
  }

  function change(id: string, update: (element: any) => object) {
    if (!api.current) return
    touch()
    api.current.updateScene({
      elements: api.current.getSceneElementsIncludingDeleted().map((element: any) =>
        element.id === id ? { ...element, ...update(element), version: element.version + 1 } : element),
      captureUpdate: CaptureUpdateAction.NEVER,
    })
    flush()
  }

  // New shapes go to the middle of what is on screen, or below the drawing if that would cover something, as one edit.
  function insert(shapes: any[], files: any[] = []) {
    const app = api.current?.getAppState() as any
    if (!api.current || !app || !shapes.length) return
    const xs = shapes.flatMap(e => [e.x, e.x + e.width]), ys = shapes.flatMap(e => [e.y, e.y + e.height])
    const dx = app.width / 2 / app.zoom.value - app.scrollX - (Math.min(...xs) + Math.max(...xs)) / 2
    let dy = app.height / 2 / app.zoom.value - app.scrollY - (Math.min(...ys) + Math.max(...ys)) / 2
    // Cards are drawn above the canvas, so anything put under one could not be seen.
    const there: any[] = [...api.current.getSceneElements()]
    const covers = there.some(e => e.x < Math.max(...xs) + dx && e.x + e.width > Math.min(...xs) + dx &&
      e.y < Math.max(...ys) + dy && e.y + e.height > Math.min(...ys) + dy)
    if (covers) dy = Math.max(...there.map(e => e.y + e.height)) + 80 - Math.min(...ys)
    const placed = shapes.map(e => ({ ...e, x: e.x + dx, y: e.y + dy }))
    flush()
    touch()
    if (files.length) api.current.addFiles(files)
    api.current.updateScene({
      elements: [...api.current.getSceneElementsIncludingDeleted(), ...placed] as any,
      appState: { selectedElementIds: Object.fromEntries(placed.map(e => [e.id, true])) } as any,
      captureUpdate: CaptureUpdateAction.NEVER,
    })
    flush()
    if (covers) api.current.setViewport({ target: placed as any, fit: 'scale-down' })
  }

  // Selects and scrolls to a shape; the canvas may still be mounting. Only the view changes, so nothing is written.
  function reveal(id: string, tries = 20) {
    const element = api.current?.getSceneElements().find((e: any) => e.id === id)
    if (!element) {
      if (tries) window.setTimeout(() => reveal(id, tries - 1), 100)
      return
    }
    api.current!.setViewport({ target: element, fit: 'none' })
    api.current!.updateScene({ appState: { selectedElementIds: { [id]: true } } as any, captureUpdate: CaptureUpdateAction.NEVER })
  }

  async function insertPictures(input: HTMLInputElement) {
    const { shapes, files } = await pictureShapes([...input.files ?? []])
    // Choosing the same file again should insert it again.
    input.value = ''
    insert(shapes, files)
  }

  async function exportAs(format: 'png' | 'svg') {
    try {
      const app = api.current
      if (!app) throw new Error('The drawing is still loading.')
      const drawn = Object.fromEntries((await formulas.current).map(file => [file.id, file]))
      const svg = await toSvg(app.getSceneElements(), app.getAppState(), { ...app.getFiles(), ...drawn }, shown.current)
      post({ kind: 'exported', format, data: format === 'svg' ? svg : await toPng(svg) })
    } catch (error) {
      post({ kind: 'exported', format, error: (error as Error).message })
    }
  }

  useEffect(() => {
    const message = (event: MessageEvent<ToWebview>) => {
      const data = event.data
      if (!data || typeof data !== 'object') return
      if (data.kind === 'broken') setBroken(data.reason)
      else if (data.kind === 'graph') setGraph(data)
      else if (data.kind === 'reveal') reveal(data.id)
      else if (data.kind === 'cards') setCards(shown.current = data.cards)
      else if (data.kind === 'export') void exportAs(data.format)
      else if (data.kind === 'load') {
        const s = state.current
        clearTimeout(s.timer)
        Object.assign(s, { revision: data.revision, touched: false, diff: createSceneDiff(data.scene.elements.map(e => e.id)), baseline: [],
          saved: new Set(data.scene.elements.flatMap(e => e.fileId ? [e.fileId] : [])) })
        // A dashboard is not fitted again when the reload keeps the view.
        if (data.keepView) s.fitted = data.revision
        setBroken(undefined)
        formulas.current = Promise.all(data.formulas.map(({ id, latex }) => formulaFile(id, latex)))
        setDoc(data)
      } else if (data.kind === 'setLink') change(data.id, () => ({ link: data.link }))
      else if (data.kind === 'setRef') change(data.id, element => {
        const { vaultdraw: old, ...rest } = element.customData ?? {}
        // A negated edge is red and dashed; an arrow that stops being one gets its plain look back.
        const look = data.ref?.negative ? NEGATIVE : old?.edge?.negative ? { strokeColor: '#1e1e1e', strokeStyle: 'solid' } : {}
        return { ...look, customData: data.ref ? { ...rest, vaultdraw: { v: 1, edge: data.ref } } : rest }
      })
    }
    const down = () => { state.current.pressed = true; touch() }
    const up = () => { state.current.pressed = false }
    const key = (event: KeyboardEvent) => {
      // The Mermaid panel's text box keeps its own undo.
      if ((event.target as HTMLElement).closest?.('.mermaid-panel')) return
      const name = event.key.toLowerCase()
      const editingText = (api.current?.getAppState() as any)?.editingTextElement
      if (!(event.ctrlKey || event.metaKey) || event.altKey || !['s', 'z', 'y'].includes(name) || (editingText && name !== 's')) {
        touch()
        schedule()
        return
      }
      // VS Code owns undo and save, so Excalidraw's own history must not see these keys.
      event.preventDefault()
      event.stopImmediatePropagation()
      flush()
      post({ kind: name === 's' ? 'save' : name === 'y' || event.shiftKey ? 'redo' : 'undo' })
    }
    window.addEventListener('message', message)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('paste', touch, true)
    window.addEventListener('drop', touch, true)
    post({ kind: 'ready' })
    return () => {
      window.removeEventListener('message', message)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('paste', touch, true)
      window.removeEventListener('drop', touch, true)
    }
  }, [])

  // Adding a picture changes no element, so it writes nothing.
  useEffect(() => {
    const loading = formulas.current
    void loading.then(files => { if (formulas.current === loading && files.length) api.current?.addFiles(files as any) })
  }, [doc])

  if (broken) return <p className="notice">This drawing is open read-only: {broken}. Use “Open as Markdown” to see the text.</p>
  if (!doc) return <p className="notice">Loading…</p>

  const elements: readonly any[] = api.current?.getSceneElements() ?? doc.scene.elements
  const byId = new Map(elements.map(element => [element.id, element]))
  const selected = view.selected.length === 1 ? byId.get(view.selected[0]!) : undefined
  const at = (element: any) => ({ left: (element.x + element.width + view.scrollX) * view.zoom - 8, top: (element.y + view.scrollY) * view.zoom - 8 })
  const dark = /vscode-(dark|high-contrast)(?!-light)/.test(document.body.className)
  // A generated arrow is put right by refreshing, not by writing its old edge back.
  const broke = selected && !selected.customData?.vaultdraw?.shows && graph.badges.find(badge => badge.id === selected.id && badge.kind !== 'finding')

  return <div className="board">
    <Excalidraw key={doc.revision} theme={dark ? 'dark' : 'light'}
      onExcalidrawAPI={(value: ExcalidrawImperativeAPI | null) => { api.current = value; redraw(n => n + 1) }}
      initialData={{
        elements: doc.scene.elements as any,
        appState: {
          viewBackgroundColor: (doc.scene.appState?.viewBackgroundColor as string) ?? '#ffffff',
          ...(doc.keepView ? { scrollX: view.scrollX, scrollY: view.scrollY, zoom: { value: view.zoom as any } } : {}),
        },
        files: Object.fromEntries(doc.files.map(file => [file.id, { ...file, created: 0 }])) as any,
        scrollToContent: !doc.keepView,
      }}
      onChange={(_: unknown, app: any) => {
        const next = { scrollX: app.scrollX, scrollY: app.scrollY, zoom: app.zoom.value, selected: Object.keys(app.selectedElementIds) }
        setView(old => JSON.stringify(old) === JSON.stringify(next) ? old : next)
        // A picture can arrive well after the click or paste that asked for it, once the last patch has gone.
        if (!state.current.touched && api.current && newImages(api.current.getSceneElements() as any, api.current.getFiles() as any, state.current.saved).length) state.current.touched = true
        if (state.current.touched) schedule()
        // The canvas's Mermaid dialog needs an Obsidian host to supply its converter, so ours opens instead.
        if (app.openDialog?.name === 'ttd') {
          api.current?.updateScene({ appState: { openDialog: null } as any, captureUpdate: CaptureUpdateAction.NEVER })
          setMermaid(true)
        }
        // A dashboard opens whole, once per load. Only the view changes, so nothing is written.
        const shapes = api.current?.getSceneElements()
        if (state.current.fitted !== doc.revision && !app.isLoading && app.width && shapes?.length && dashboardOf(shapes)) {
          state.current.fitted = doc.revision
          window.setTimeout(() => api.current?.setViewport({ target: shapes, fit: 'scale-down', offsets: { top: 120, bottom: 110 } }), 100)
        }
      }}
      validateEmbeddable={embeds}
      renderEmbeddable={(element: any) => <Card card={cards[element.link]} />}
      onLinkOpen={(element: any, event: Event) => {
        event.preventDefault()
        if (element.link) post({ kind: 'open', link: element.link })
      }}
      aiEnabled={false}
      UIOptions={{ tools: { image: true }, canvasActions: { loadScene: false, saveToActiveFile: false, saveAsImage: false, export: false, toggleTheme: false, clearCanvas: false } }}
    />
    {graph.badges.map(badge => {
      const element = byId.get(badge.id)
      return element && <span key={badge.id + badge.kind} className={'badge ' + badge.kind} style={at(element)} title={badge.message}>!</span>
    })}
    {mermaid && <MermaidPanel insert={insert} close={() => setMermaid(false)} />}
    {formula && <FormulaPanel insert={insert} close={() => setFormula(false)} />}
    <div className="actions">
      {graph.notice && <span className="status">{graph.notice}</span>}
      <label className="pick">Insert picture…<input type="file" multiple accept={PICTURES} onChange={event => void insertPictures(event.target)} /></label>
      <button onClick={() => setFormula(true)}>Insert formula…</button>
      {graph.available && dashboardOf(elements) && <button onClick={() => { flush(); post({ kind: 'refreshDashboard' }) }}>Refresh dashboard</button>}
      {selected && selected.type !== 'arrow' && <button onClick={() => post({ kind: 'linkShape', id: selected.id })}>Link shape…</button>}
      {selected && ['rectangle', 'ellipse', 'diamond'].includes(selected.type) && cardable(selected.link) &&
        <button onClick={() => { flush(); post({ kind: 'card', id: selected.id }) }}>Show as card</button>}
      {selected?.type === 'embeddable' && cardable(selected.link) &&
        <button onClick={() => { flush(); post({ kind: 'box', id: selected.id }) }}>Show as box</button>}
      {selected?.link && <button onClick={() => post({ kind: 'open', link: selected.link })}>Open link</button>}
      {graph.available && selected && !refOf(selected) && arrowEnds(elements, selected.id) &&
        <button onClick={() => { flush(); post({ kind: 'promote', id: selected.id }) }}>Make typed edge…</button>}
      {selected && refOf(selected) && <span className="status">{label(refOf(selected)!)}</span>}
      {broke && <button onClick={() => post({ kind: 'repair', id: selected.id })}>Fix edge…</button>}
    </div>
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
