import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import type { PageText } from './scale.ts'
import { extractVectors, multiply, OP, type Matrix, type OperatorList, type PdfVectors } from './vectors.ts'

/** Painting of pictures and shadings (the part that is not geometry). */
const PICTURES = new Set([62, 83, 84, 85, 86, 87, 88, 89, 90])

export interface ReadPage {
  width: number
  height: number
  vectors: PdfVectors
  texts: PageText[]
  hasImages: boolean
}

interface Objects {
  has: (id: string) => boolean
  get: (id: string, callback?: (v: unknown) => void) => unknown
}

/** Geometry and texts of a page, in points of paper from its top-left corner. */
export async function readPage(doc: PDFDocumentProxy, page: PDFPageProxy): Promise<ReadPage> {
  const view = page.getViewport({ scale: 1 })
  const [list, layers, content] = await Promise.all([page.getOperatorList(), doc.getOptionalContentConfig(), page.getTextContent()])
  const common = page.commonObjs as unknown as Objects
  const own = page.objs as unknown as Objects
  const store = (id: string) => (id.startsWith('g_') ? common : own)

  // Fonts finish loading a moment after the list of operators.
  const fonts = new Set<string>()
  list.fnArray.forEach((fn: number, i: number) => {
    if (fn === OP.setFont) fonts.add(list.argsArray[i][0] as string)
  })
  await Promise.all([...fonts].map((id) => (common.has(id) ? null : new Promise<void>((ok) => {
    common.get(id, () => ok())
    setTimeout(ok, 5000)
  }))))

  const get = (id: string): unknown => {
    for (const o of [store(id), common, own]) if (o.has(id)) return o.get(id)
    return null
  }
  const vectors = extractVectors(list as OperatorList, view.transform as Matrix, view, {
    getObject: get,
    isVisible: (p) => layers.isVisible(p),
  })
  const texts: PageText[] = []
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue
    const t = multiply(view.transform as Matrix, item.transform as Matrix)
    const angle = Math.atan2(t[1], t[0])
    const height = Math.hypot(t[2], t[3])
    // `width` is along the writing; the origin is the baseline's start.
    const w = item.width / 2
    texts.push({
      str: item.str,
      x: t[4] + Math.cos(angle) * w + Math.sin(angle) * height * 0.35,
      y: t[5] + Math.sin(angle) * w - Math.cos(angle) * height * 0.35,
      angle,
      height,
    })
  }
  const hasImages = list.fnArray.some((fn: number) => PICTURES.has(fn))
  return { width: view.width, height: view.height, vectors, texts, hasImages }
}
