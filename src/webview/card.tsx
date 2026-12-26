import { useEffect, useMemo, useState } from 'react'
import type { Card as Content, Part } from './protocol.ts'

const TAGS = new Set('H1 H2 H3 H4 H5 H6 P UL OL LI PRE CODE EM STRONG DEL BLOCKQUOTE TABLE THEAD TBODY TR TH TD HR BR SPAN DIV A INPUT'.split(' '))

/** A note's HTML may hold anything, so only plain formatting survives: no attributes, links, images or scripts. */
export function clean(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  for (const element of [...parsed.body.querySelectorAll('*')]) {
    if (!element.isConnected) continue
    if (!TAGS.has(element.tagName) || element.tagName === 'INPUT') element.remove()
    else for (const name of element.getAttributeNames()) element.removeAttribute(name)
  }
  return parsed.body.innerHTML
}

/** Shown as an image, so nothing inside a diagram's SVG can run or load anything. */
function Diagram({ source }: { source: string }) {
  const [drawn, setDrawn] = useState<{ url?: string; error?: string }>({})
  useEffect(() => {
    let current = true
    import('pele').then(({ render }) => {
      if (current) setDrawn({ url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(render(source).svg) })
    }).catch(error => { if (current) setDrawn({ error: (error as Error).message }) })
    return () => { current = false }
  }, [source])
  if (drawn.error) return <><p className="missing">{drawn.error}</p><pre>{source}</pre></>
  return drawn.url ? <img className="diagram" src={drawn.url} alt="Mermaid diagram" /> : null
}

function Block({ part }: { part: Part }) {
  const html = useMemo(() => 'html' in part ? clean(part.html) : undefined, [part])
  if ('mermaid' in part) return <Diagram source={part.mermaid} />
  if ('code' in part) return <pre>{part.code}</pre>
  return <div dangerouslySetInnerHTML={{ __html: html! }} />
}

export function Card({ card }: { card?: Content }) {
  return <div className="card">
    <header>{card?.title ?? 'Loading…'}</header>
    <div className="body">
      {card?.missing && <p className="missing">{card.missing}</p>}
      {card?.parts?.map((part, i) => <Block key={i} part={part} />)}
      {card?.code !== undefined && <pre>{card.code}</pre>}
    </div>
  </div>
}
