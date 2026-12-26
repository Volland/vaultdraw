import { CaptureUpdateAction, Excalidraw } from '@zsviczian/excalidraw'
import '@zsviczian/excalidraw/index.css'
import type { ExcalidrawImperativeAPI } from '@zsviczian/excalidraw/types'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createSceneDiff } from '../format/scene.ts'
import type { Element } from '../format/format.ts'
import { arrowEnds, dashboardOf, refOf, type Badge } from '../graph/model.ts'
import { VERSION, type FromWebview, type ToWebview } from './protocol.ts'
import './main.css'

declare function acquireVsCodeApi(): { postMessage(message: unknown): void }
const bridge = acquireVsCodeApi()
const post = (message: FromWebview) => bridge.postMessage({ ...message, v: VERSION })

type Load = Extract<ToWebview, { kind: 'load' }>
type View = { scrollX: number; scrollY: number; zoom: number; selected: string[] }

function App() {
  const [doc, setDoc] = useState<Load>()
  const [broken, setBroken] = useState<string>()
  const [graph, setGraph] = useState<{ available: boolean; badges: Badge[]; notice?: string }>({ available: false, badges: [] })
  const [view, setView] = useState<View>({ scrollX: 0, scrollY: 0, zoom: 1, selected: [] })
  const [, redraw] = useState(0)
  const api = useRef<ExcalidrawImperativeAPI | null>(null)
  const state = useRef({ revision: 0, baseline: [] as Element[], diff: createSceneDiff([]), touched: false, timer: 0, pressed: false, fitted: -1 })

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
    if (patch.elements.length || patch.order) post({ kind: 'patch', revision: s.revision, patch })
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

  useEffect(() => {
    const message = (event: MessageEvent<ToWebview>) => {
      const data = event.data
      if (!data || typeof data !== 'object') return
      if (data.kind === 'broken') setBroken(data.reason)
      else if (data.kind === 'graph') setGraph(data)
      else if (data.kind === 'reveal') reveal(data.id)
      else if (data.kind === 'load') {
        const s = state.current
        clearTimeout(s.timer)
        Object.assign(s, { revision: data.revision, touched: false, diff: createSceneDiff(data.scene.elements.map(e => e.id)), baseline: [] })
        setBroken(undefined)
        setDoc(data)
      } else if (data.kind === 'setLink') change(data.id, () => ({ link: data.link }))
      else if (data.kind === 'setRef') change(data.id, element => {
        const { vaultdraw: _old, ...rest } = element.customData ?? {}
        return { customData: data.ref ? { ...rest, vaultdraw: { v: 1, edge: data.ref } } : rest }
      })
    }
    const down = () => { state.current.pressed = true; touch() }
    const up = () => { state.current.pressed = false }
    const key = (event: KeyboardEvent) => {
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
    post({ kind: 'ready' })
    return () => {
      window.removeEventListener('message', message)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('paste', touch, true)
    }
  }, [])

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
        appState: { viewBackgroundColor: (doc.scene.appState?.viewBackgroundColor as string) ?? '#ffffff' },
        files: Object.fromEntries(doc.files.map(file => [file.id, { ...file, created: 0 }])) as any,
        scrollToContent: true,
      }}
      onChange={(_: unknown, app: any) => {
        const next = { scrollX: app.scrollX, scrollY: app.scrollY, zoom: app.zoom.value, selected: Object.keys(app.selectedElementIds) }
        setView(old => JSON.stringify(old) === JSON.stringify(next) ? old : next)
        if (state.current.touched) schedule()
        // A dashboard opens whole, once per load. Only the view changes, so nothing is written.
        const shapes = api.current?.getSceneElements()
        if (state.current.fitted !== doc.revision && !app.isLoading && app.width && shapes?.length && dashboardOf(shapes)) {
          state.current.fitted = doc.revision
          window.setTimeout(() => api.current?.setViewport({ target: shapes, fit: 'scale-down', offsets: { top: 120, bottom: 110 } }), 100)
        }
      }}
      onLinkOpen={(element: any, event: Event) => {
        event.preventDefault()
        if (element.link) post({ kind: 'open', link: element.link })
      }}
      UIOptions={{ tools: { image: false }, canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: false, clearCanvas: false } }}
    />
    {graph.badges.map(badge => {
      const element = byId.get(badge.id)
      return element && <span key={badge.id + badge.kind} className={'badge ' + badge.kind} style={at(element)} title={badge.message}>!</span>
    })}
    <div className="actions">
      {graph.notice && <span className="status">{graph.notice}</span>}
      {graph.available && dashboardOf(elements) && <button onClick={() => { flush(); post({ kind: 'refreshDashboard' }) }}>Refresh dashboard</button>}
      {selected && selected.type !== 'arrow' && <button onClick={() => post({ kind: 'linkShape', id: selected.id })}>Link shape…</button>}
      {selected?.link && <button onClick={() => post({ kind: 'open', link: selected.link })}>Open link</button>}
      {graph.available && selected && !refOf(selected) && arrowEnds(elements, selected.id) &&
        <button onClick={() => { flush(); post({ kind: 'promote', id: selected.id }) }}>Make typed edge…</button>}
      {selected && refOf(selected) && <span className="status">{refOf(selected)!.type}</span>}
      {broke && <button onClick={() => post({ kind: 'repair', id: selected.id })}>Fix edge…</button>}
    </div>
  </div>
}

createRoot(document.getElementById('root')!).render(<App />)
