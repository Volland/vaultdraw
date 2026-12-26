// A formula is stored as `fileId: $$latex$$` under Embedded Files. Used by the editor and the webview, so no Node here.

const SVG = /^data:image\/svg\+xml;base64,/

/** The LaTeX as it can be written on one line, or nothing when it would not survive that. */
export function oneLine(latex: string): string | undefined {
  const line = latex.replace(/\s*[\r\n]+\s*/g, ' ').trim()
  // An unescaped % would comment out the rest of the joined line.
  const comment = /(?<!\\)(?:\\\\)*%/.test(line)
  return !line || comment || line.includes('$$') || line.startsWith('$') || line.endsWith('$') ? undefined : line
}

/** The LaTeX a rendered formula picture carries, if it is one. */
export function latexOf(dataURL: string): string | undefined {
  if (!SVG.test(dataURL)) return
  const svg = new TextDecoder().decode(Uint8Array.from(atob(dataURL.replace(SVG, '')), c => c.charCodeAt(0)))
  const found = /^<svg\b[^>]*? data-latex="([^"]*)"/.exec(svg)?.[1]
  // Some other program's attribute of the same name need not be ours.
  try { return found === undefined ? undefined : decodeURIComponent(found) } catch { return }
}
