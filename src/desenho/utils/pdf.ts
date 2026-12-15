import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'

/** PDF points per meter of paper (1 pt = 1/72 in). */
export const POINTS_PER_METER = 72 / 0.0254
/** Longest side of the rendered page, in pixels (sharp enough to zoom, light on memory). */
const MAX_PX = 4096

async function pdfjs() {
  const lib = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  lib.GlobalWorkerOptions.workerSrc = worker.default
  return lib
}

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const lib = await pdfjs()
  return lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
}

export interface PdfVectors {
  /** Segments x1,y1,x2,y2 in image pixels (same space as the raster) */
  positions: Float32Array
  /** One RGB color per segment */
  colors: Uint8Array
}

export interface RenderedPage {
  blob: Blob
  width: number
  height: number
  /** Paper size in meters (for the print-scale option) */
  paperWidth: number
  paperHeight: number
  /** Page width in PDF points */
  pointsWidth: number
  /** The drawing's own lines (vector), when the page has any */
  vectors?: PdfVectors
}

// pdf.js operator codes (OPS) and path commands (DrawOPS) used below.
const OP = {
  save: 10,
  restore: 11,
  transform: 12,
  constructPath: 91,
  setStrokeRGBColor: 58,
  setFillRGBColor: 59,
  formBegin: 74,
  formEnd: 75,
}
const STROKES = new Set([20, 21, 24, 25, 26, 27])
const FILLS = new Set([22, 23, 24, 25, 26, 27])
const DRAW = { moveTo: 0, lineTo: 1, curveTo: 2, quadraticCurveTo: 3, closePath: 4 }

type M = [number, number, number, number, number, number]
const mul = (m1: M, m2: M): M => [
  m1[0] * m2[0] + m1[2] * m2[1],
  m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3],
  m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
  m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
]

function hexToRgb(hex: unknown): [number, number, number] {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return [0, 0, 0]
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}

/**
 * Reads the page's drawing operators and turns every stroked or filled path into line
 * segments (curves flattened), in the raster's pixel space. This is what keeps the base
 * crisp at any zoom: the lines are drawn by the 3D engine, not as a picture.
 */
async function extractVectors(page: PDFPageProxy, viewportTransform: number[]): Promise<PdfVectors> {
  const { fnArray, argsArray } = await page.getOperatorList()
  const pos: number[] = []
  const col: number[] = []
  let ctm = viewportTransform.slice(0, 6) as M
  let stroke: [number, number, number] = [0, 0, 0]
  let fill: [number, number, number] = [0, 0, 0]
  const stack: { ctm: M; stroke: typeof stroke; fill: typeof fill }[] = []
  const LIMIT = 2_000_000 // segments

  const emit = (data: ArrayLike<number>, color: [number, number, number]) => {
    const pt = (x: number, y: number): [number, number] => [
      ctm[0] * x + ctm[2] * y + ctm[4],
      ctm[1] * x + ctm[3] * y + ctm[5],
    ]
    let cur: [number, number] | null = null
    let start: [number, number] | null = null
    let curRaw: [number, number] = [0, 0]
    const seg = (a: [number, number], b: [number, number]) => {
      if (pos.length / 4 >= LIMIT) return
      if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-6) return
      pos.push(a[0], a[1], b[0], b[1])
      col.push(color[0], color[1], color[2])
    }
    for (let i = 0; i < data.length; ) {
      const op = data[i++]
      if (op === DRAW.moveTo) {
        curRaw = [data[i++], data[i++]]
        cur = pt(curRaw[0], curRaw[1])
        start = cur
      } else if (op === DRAW.lineTo) {
        curRaw = [data[i++], data[i++]]
        const p = pt(curRaw[0], curRaw[1])
        if (cur) seg(cur, p)
        cur = p
      } else if (op === DRAW.curveTo || op === DRAW.quadraticCurveTo) {
        const n = op === DRAW.curveTo ? 3 : 2
        const ctrl: number[] = []
        for (let k = 0; k < n * 2; k++) ctrl.push(data[i++])
        const p0 = curRaw
        const steps = 10
        for (let k = 1; k <= steps; k++) {
          const t = k / steps
          const u = 1 - t
          let x: number
          let y: number
          if (n === 3) {
            x = u * u * u * p0[0] + 3 * u * u * t * ctrl[0] + 3 * u * t * t * ctrl[2] + t * t * t * ctrl[4]
            y = u * u * u * p0[1] + 3 * u * u * t * ctrl[1] + 3 * u * t * t * ctrl[3] + t * t * t * ctrl[5]
          } else {
            x = u * u * p0[0] + 2 * u * t * ctrl[0] + t * t * ctrl[2]
            y = u * u * p0[1] + 2 * u * t * ctrl[1] + t * t * ctrl[3]
          }
          const p = pt(x, y)
          if (cur) seg(cur, p)
          cur = p
        }
        curRaw = [ctrl[n * 2 - 2], ctrl[n * 2 - 1]]
      } else if (op === DRAW.closePath) {
        if (cur && start) seg(cur, start)
        cur = start
      } else break
    }
  }

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i]
    const args = argsArray[i] as unknown[]
    switch (fn) {
      case OP.save:
        stack.push({ ctm, stroke, fill })
        break
      case OP.restore: {
        const st = stack.pop()
        if (st) ({ ctm, stroke, fill } = st)
        break
      }
      case OP.transform:
        ctm = mul(ctm, args as M)
        break
      case OP.formBegin:
        stack.push({ ctm, stroke, fill })
        if (Array.isArray(args[0]) || ArrayBuffer.isView(args[0])) ctm = mul(ctm, Array.from(args[0] as number[]) as M)
        break
      case OP.formEnd: {
        const st = stack.pop()
        if (st) ({ ctm, stroke, fill } = st)
        break
      }
      case OP.setStrokeRGBColor:
        stroke = hexToRgb(args[0])
        break
      case OP.setFillRGBColor:
        fill = hexToRgb(args[0])
        break
      case OP.constructPath: {
        const paint = args[0] as number
        const data = (args[1] as ArrayLike<number>[] | undefined)?.[0]
        if (!data) break
        if (STROKES.has(paint)) emit(data, stroke)
        else if (FILLS.has(paint)) emit(data, fill)
        break
      }
    }
  }
  return { positions: new Float32Array(pos), colors: new Uint8Array(col) }
}

/**
 * Renders one page (1-based). The lines come out as vectors; the picture keeps only what is
 * not a line (texts, logos, photos) on a transparent background.
 */
export async function renderPdfPage(doc: PDFDocumentProxy, pageNumber: number): Promise<RenderedPage> {
  const page = await doc.getPage(pageNumber)
  const base = page.getViewport({ scale: 1 })
  const scale = Math.min(MAX_PX / Math.max(base.width, base.height), 8)
  const viewport = page.getViewport({ scale })
  const vectors = await extractVectors(page, viewport.transform)
  const hasVectors = vectors.positions.length > 0

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  const ctx = canvas.getContext('2d')!
  if (!hasVectors) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
    // Lines are drawn as vectors: leave paths out of the picture.
    ...(hasVectors
      ? { background: 'rgba(0,0,0,0)', operationsFilter: (i: number, list: { fnArray: number[] }) => list.fnArray[i] !== OP.constructPath }
      : {}),
  } as Parameters<typeof page.render>[0]).promise
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem'))), 'image/png'),
  )
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    paperWidth: base.width / POINTS_PER_METER,
    paperHeight: base.height / POINTS_PER_METER,
    pointsWidth: base.width,
    vectors: hasVectors ? vectors : undefined,
  }
}

/** Pictures (PNG/JPG) come in as they are. */
export async function readImage(file: File): Promise<RenderedPage> {
  const url = URL.createObjectURL(file)
  const img = new Image()
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = reject
    img.src = url
  })
  URL.revokeObjectURL(url)
  return { blob: file, width: img.naturalWidth, height: img.naturalHeight, paperWidth: 0, paperHeight: 0, pointsWidth: 0 }
}

const UNIT_METERS: Record<string, number> = {
  m: 1,
  mt: 1,
  cm: 0.01,
  mm: 0.001,
  km: 1000,
  in: 0.0254,
  '"': 0.0254,
  ft: 0.3048,
  "'": 0.3048,
  yd: 0.9144,
}

/** Bytes of every Flate stream inflated (object streams hide the measure dictionaries). */
async function inflateStreams(bytes: Uint8Array, latin: string): Promise<string[]> {
  const out: string[] = []
  const re = /\/FlateDecode[\s\S]{0,300}?stream\r?\n/g
  let m: RegExpExecArray | null
  let budget = 400
  while ((m = re.exec(latin)) && budget-- > 0) {
    const start = m.index + m[0].length
    const end = latin.indexOf('endstream', start)
    if (end < 0) break
    // Only small streams: measure info lives in object streams, not in page drawings.
    if (end - start > 2_000_000) continue
    try {
      const ds = new DecompressionStream('deflate')
      const buf = await new Response(new Blob([bytes.slice(start, end)]).stream().pipeThrough(ds)).arrayBuffer()
      const text = new TextDecoder('latin1').decode(buf)
      if (text.includes('/RL') || text.includes('/Measure')) out.push(text)
    } catch {
      /* not a plain zlib stream: skip */
    }
  }
  return out
}

/**
 * Real-world meters per PDF point, from the measurement dictionary that Revit, AutoCAD and
 * other CAD programs write into the viewports (/Measure /Subtype /RL /X [<< /U (m) /C … >>]).
 * Null when the file has none.
 */
export async function detectPdfScale(file: File): Promise<number | null> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const latin = new TextDecoder('latin1').decode(bytes)
  const texts = [latin]
  if (!/\/Subtype\s*\/RL/.test(latin)) texts.push(...(await inflateStreams(bytes, latin)))
  const found: number[] = []
  for (const text of texts) {
    const re = /\/Subtype\s*\/RL[\s\S]{0,800}?\/X\s*\[\s*(?:\d+\s+\d+\s+R|<<([\s\S]*?)>>)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      const dict = m[1] ?? ''
      const c = /\/C\s+([\d.eE+-]+)/.exec(dict)
      const u = /\/U\s*\(([^)]*)\)/.exec(dict)
      if (!c || !u) continue
      const unit = UNIT_METERS[u[1].trim().toLowerCase()]
      const v = Number(c[1]) * (unit ?? NaN)
      if (Number.isFinite(v) && v > 0) found.push(v)
    }
  }
  if (!found.length) return null
  // Several viewports: the most frequent scale wins.
  const count = new Map<number, number>()
  for (const v of found) {
    const k = Number(v.toPrecision(6))
    count.set(k, (count.get(k) ?? 0) + 1)
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0][0]
}

/** Paper scale ("1:50") equivalent to meters-per-point, for display. */
export function scaleLabel(metersPerPoint: number) {
  return `1:${Math.round(metersPerPoint * POINTS_PER_METER)}`
}
