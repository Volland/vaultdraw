/** A drawing as SVG or PNG, with the content of its cards laid over the canvas's own rendering, as on screen. */
import { exportToSvg, getCommonBounds } from '@zsviczian/excalidraw'
import { clean } from './card.tsx'
import type { Card } from './protocol.ts'

const PADDING = 20
const SVG = 'http://www.w3.org/2000/svg'
// An exported file has none of the editor's stylesheets or fonts, so a card brings its own.
const STYLE = `.card{display:flex;flex-direction:column;box-sizing:border-box;width:100%;height:100%;overflow:hidden;background:#fff;color:#1e1e1e;font:13px/1.45 system-ui,sans-serif;text-align:left;border:1px solid #ccc}
.card header{padding:6px 10px;font-weight:600;border-bottom:1px solid #ddd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card .body{flex:1;overflow:hidden;padding:0 10px}
.card pre{font:12px/1.45 ui-monospace,monospace;white-space:pre-wrap}
.card table{border-collapse:collapse}.card td,.card th{border:1px solid #ddd;padding:2px 6px}
.card .missing{color:#c92a2a}.card img{display:block;max-width:100%;margin:8px auto}`

function make(tag: string, props: { className?: string; textContent?: string; innerHTML?: string; src?: string } = {}) {
  return Object.assign(document.createElement(tag), props)
}

async function cardNode(card: Card) {
  const body = make('div', { className: 'body' })
  if (card.missing) body.append(make('p', { className: 'missing', textContent: card.missing }))
  for (const part of card.parts ?? []) {
    if ('html' in part) body.append(make('div', { innerHTML: clean(part.html) }))
    else if ('code' in part) body.append(make('pre', { textContent: part.code }))
    else {
      try {
        const { render } = await import('pele')
        body.append(make('img', { src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(render(part.mermaid).svg) }))
      } catch {
        body.append(make('pre', { textContent: part.mermaid }))
      }
    }
  }
  if (card.code !== undefined) body.append(make('pre', { textContent: card.code }))
  const node = make('div', { className: 'card' })
  node.append(make('style', { textContent: STYLE }), make('header', { textContent: card.title }), body)
  return node
}

// @tg: implements:: [[requirements#Export]]
export async function toSvg(elements: readonly any[], appState: any, files: any, cards: Record<string, Card>) {
  if (!elements.length) throw new Error('There is nothing to export.')
  const svg = await exportToSvg({ elements: elements as any, appState: { ...appState, exportBackground: true, exportWithDarkMode: false }, files, exportPadding: PADDING })
  // Wiki links mean nothing outside the project.
  for (const anchor of svg.querySelectorAll('a')) if (/^!?\[\[/.test(anchor.getAttribute('href') ?? '')) anchor.replaceWith(...anchor.childNodes)
  const [minX, minY] = getCommonBounds(elements as any)
  for (const element of elements) {
    const card = element.type === 'embeddable' && cards[element.link]
    if (!card) continue
    const frame = document.createElementNS(SVG, 'foreignObject')
    const x = element.x - minX + PADDING, y = element.y - minY + PADDING
    for (const [name, value] of Object.entries({ x, y, width: element.width, height: element.height })) frame.setAttribute(name, String(value))
    if (element.angle) frame.setAttribute('transform', `rotate(${element.angle * 180 / Math.PI} ${x + element.width / 2} ${y + element.height / 2})`)
    frame.append(await cardNode(card))
    svg.append(frame)
  }
  return new XMLSerializer().serializeToString(svg)
}

/** The SVG painted at twice its size. It is loaded as a data URL, which lets a canvas be read back. */
export async function toPng(svg: string): Promise<string> {
  const image = new Image()
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await image.decode()
  const scale = Math.min(2, 16000 / Math.max(image.width, image.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(image.width * scale), height: Math.ceil(image.height * scale) })
  const context = canvas.getContext('2d')!
  context.scale(scale, scale)
  context.drawImage(image, 0, 0)
  return canvas.toDataURL('image/png')
}
