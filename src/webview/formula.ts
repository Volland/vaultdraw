/** Draws LaTeX as an SVG picture. MathJax is loaded only when the first formula is needed. */

export type Picture = { dataURL: string; width: number; height: number; error?: string }

// MathJax measures in ex; 9px matches 20px text.
const EX = 9
const INK = '#1e1e1e'
const ERROR = '#c92a2a'

async function load() {
  const { mathjax, TeX, SVG, liteAdaptor, RegisterHTMLHandler, AllPackages } = await import('./mathjax.ts')
  const adaptor = liteAdaptor()
  RegisterHTMLHandler(adaptor)
  // MathJax escapes only quotes in attributes, and nothing in href or style, but a picture must be well formed.
  const parser = (adaptor as any).parser
  for (const name of Object.keys(parser.constructor.CDATA_ATTR)) delete parser.constructor.CDATA_ATTR[name]
  parser.protectAttribute = (text: unknown) => parser.protectHTML(String(text)).replace(/"/g, '&quot;')
  // The last two would draw a mistake instead of reporting it; bussproofs needs a real page to measure.
  const packages = AllPackages.filter((name: string) => !['bussproofs', 'noundefined', 'noerrors'].includes(name))
  // A new document each time: labels and \def would otherwise carry over to the next formula.
  return (latex: string) => adaptor.innerHTML(mathjax.document('', {
    InputJax: new TeX({ packages, formatError: (_: unknown, error: { message: string }) => { throw new Error(error.message) } }),
    OutputJax: new SVG({ fontCache: 'local' }),
  }).convert(latex, { display: true }) as any)
}
let mathjax: ReturnType<typeof load> | undefined

function picture(latex: string, svg: string, width: number, height: number): Picture {
  const tagged = svg.replace('<svg', `<svg data-latex="${encodeURIComponent(latex)}"`)
  const bytes = new TextEncoder().encode(tagged)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return { dataURL: 'data:image/svg+xml;base64,' + btoa(binary), width, height }
}

// @tg: implements:: [[requirements#Formulas]]
export async function renderFormula(latex: string): Promise<Picture> {
  try {
    const convert = await (mathjax ??= load())
    let width = 0, height = 0
    // Only the outer size is changed: inner parts are sized against each other.
    const svg = convert(latex).replace(/^<svg[^>]*>/, open => {
      // A numbered formula is as wide as its page, with the width it needs given beside that.
      const least = /min-width: ([\d.]+)ex;?/.exec(open)
      const sized = open.replace(/ ?min-width: [\d.]+ex;?/, '')
        .replace(' width="100%"', ` width="${least?.[1]}ex"`)
        .replace(/ width="([\d.]+)ex"/, (_, n) => ` width="${width = Math.ceil(Number(n) * EX)}"`)
        .replace(/ height="([\d.]+)ex"/, (_, n) => ` height="${height = Math.ceil(Number(n) * EX)}"`)
      return sized.includes(' viewBox=') ? sized : sized.replace(/>$/, ` viewBox="0 0 ${width} ${height}">`)
    }).replaceAll('currentColor', INK)
    return picture(latex, svg, width, height)
  } catch (failed) {
    const text = latex.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
    const width = Math.min(600, 20 + latex.length * 10)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="28" viewBox="0 0 ${width} 28">` +
      `<text x="4" y="19" font-family="monospace" font-size="16" fill="${ERROR}">${text}</text></svg>`
    return { ...picture(latex, svg, width, 28), error: (failed as Error).message }
  }
}

export async function formulaFile(id: string, latex: string) {
  const { dataURL } = await renderFormula(latex)
  return { id, dataURL, mimeType: 'image/svg+xml', created: Date.now() }
}
