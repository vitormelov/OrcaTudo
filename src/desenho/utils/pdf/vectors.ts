import { ShapeUtils, Vector2 } from 'three'

/**
 * Turns the drawing operators of a PDF page into real geometry: lines, filled shapes and
 * the outlines of the letters. Nothing here is a picture, so the base is crisp at any zoom
 * and every line can be snapped to. Space: page points (1/72 in of paper), origin top-left.
 */

/** What a segment is for. */
export const SEG = {
  /** Straight line: drawn, and snaps at its ends, middle and along it */
  line: 0,
  /** Piece of a flattened curve: drawn, snaps only along it */
  curve: 1,
  /** Dash (the whole line is there as `hidden`) or hatch stroke: drawn, no snap */
  dash: 2,
  /** Whole line behind the dashes: not drawn, snaps like a line */
  hidden: 3,
} as const

export interface PdfVectors {
  /** Segments x1,y1,x2,y2 */
  positions: Float32Array
  /** One RGB per segment */
  colors: Uint8Array
  /** One SEG code per segment */
  kinds: Uint8Array
  /** Filled shapes and letters: triangles, in the PDF's drawing order */
  fillPositions: Float32Array
  /** One RGB per fill vertex */
  fillColors: Uint8Array
  fillIndex: Uint32Array
  /** Centers of circles (x, y), to snap like Revit does */
  centers: Float32Array
}

export interface OperatorList {
  fnArray: ArrayLike<number>
  argsArray: ArrayLike<unknown>
}

interface Env {
  /** Fonts and glyph outlines loaded by pdf.js (commonObjs / objs) */
  getObject: (id: string) => unknown
  /** Layer visible in the PDF's own configuration */
  isVisible?: (properties: unknown) => boolean
}

// pdf.js operator codes (OPS).
export const OP = {
  setLineWidth: 2,
  setDash: 6,
  setGState: 9,
  save: 10,
  restore: 11,
  transform: 12,
  endPath: 28,
  clip: 29,
  eoClip: 30,
  beginText: 31,
  setCharSpacing: 33,
  setWordSpacing: 34,
  setHScale: 35,
  setLeading: 36,
  setFont: 37,
  setTextRenderingMode: 38,
  setTextRise: 39,
  moveText: 40,
  setLeadingMoveText: 41,
  setTextMatrix: 42,
  nextLine: 43,
  showText: 44,
  setStrokeColorN: 53,
  setFillColorN: 55,
  setStrokeRGBColor: 58,
  setFillRGBColor: 59,
  beginMarkedContent: 69,
  beginMarkedContentProps: 70,
  endMarkedContent: 71,
  formBegin: 74,
  formEnd: 75,
  beginGroup: 76,
  endGroup: 77,
  beginAnnotation: 80,
  endAnnotation: 81,
  constructPath: 91,
  setStrokeTransparent: 92,
  setFillTransparent: 93,
} as const
const STROKES = new Set([20, 21, 24, 25, 26, 27])
const CLOSES = new Set([21, 26, 27])
const FILLS = new Set([22, 23, 24, 25, 26, 27])
const EVEN_ODD = new Set([23, 25, 27])
const DRAW = { moveTo: 0, lineTo: 1, curveTo: 2, quadraticCurveTo: 3, closePath: 4 }

export type Matrix = [number, number, number, number, number, number]
export const multiply = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
]
const asMatrix = (v: unknown): Matrix | null =>
  Array.isArray(v) || ArrayBuffer.isView(v) ? (Array.from(v as ArrayLike<number>).slice(0, 6) as Matrix) : null

type Rgb = [number, number, number]
type Box = [number, number, number, number]
const BLACK: Rgb = [0, 0, 0]
/** Color as seen over the paper; null when there is nothing to see. */
const over = (c: Rgb | null, alpha: number): Rgb | null => {
  if (!c || alpha < 0.02) return null
  if (alpha > 0.98) return c
  // A translucent white is only a veil: it must not hide what is under it.
  return isWhite(c) ? null : [0, 1, 2].map((i) => Math.round(255 - (255 - c[i]) * alpha)) as Rgb
}
const isWhite = (c: Rgb) => c[0] > 250 && c[1] > 250 && c[2] > 250

function hexToRgb(hex: unknown): Rgb {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return BLACK
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}

/** Growable typed array: big plans have hundreds of thousands of lines. */
class Floats {
  data = new Float32Array(1 << 14)
  n = 0
  push4(a: number, b: number, c: number, d: number) {
    if (this.n + 4 > this.data.length) this.grow()
    this.data[this.n++] = a
    this.data[this.n++] = b
    this.data[this.n++] = c
    this.data[this.n++] = d
  }
  push2(a: number, b: number) {
    if (this.n + 2 > this.data.length) this.grow()
    this.data[this.n++] = a
    this.data[this.n++] = b
  }
  private grow() {
    const next = new Float32Array(this.data.length * 2)
    next.set(this.data)
    this.data = next
  }
  done() {
    return this.data.slice(0, this.n)
  }
}

interface Contour {
  /** Flat x,y */
  pts: number[]
  closed: boolean
  /** Per segment: came from a curve */
  curved: boolean[]
}

/** Path data (DrawOPS) → polylines, with the curves flattened to `tolerance`. */
function flatten(data: ArrayLike<number>, m: Matrix, tolerance: number, fixedSteps = 0): Contour[] {
  const out: Contour[] = []
  let c: Contour | null = null
  let rx = 0
  let ry = 0
  const X = (x: number, y: number) => m[0] * x + m[2] * y + m[4]
  const Y = (x: number, y: number) => m[1] * x + m[3] * y + m[5]
  const start = (x: number, y: number) => {
    c = { pts: [X(x, y), Y(x, y)], closed: false, curved: [] }
    out.push(c)
  }
  for (let i = 0; i < data.length; ) {
    const op = data[i++]
    if (op === DRAW.moveTo) {
      rx = data[i++]
      ry = data[i++]
      start(rx, ry)
    } else if (op === DRAW.lineTo) {
      rx = data[i++]
      ry = data[i++]
      if (!c) start(rx, ry)
      else {
        const k = c as Contour
        k.pts.push(X(rx, ry), Y(rx, ry))
        k.curved.push(false)
      }
    } else if (op === DRAW.curveTo || op === DRAW.quadraticCurveTo) {
      let x1 = data[i++]
      let y1 = data[i++]
      let x2 = data[i++]
      let y2 = data[i++]
      let x3 = x2
      let y3 = y2
      if (op === DRAW.curveTo) {
        x3 = data[i++]
        y3 = data[i++]
      } else {
        x2 = x3 + (2 / 3) * (x1 - x3)
        y2 = y3 + (2 / 3) * (y1 - y3)
        x1 = rx + (2 / 3) * (x1 - rx)
        y1 = ry + (2 / 3) * (y1 - ry)
      }
      if (!c) start(rx, ry)
      const k = c! as Contour
      const p = [X(rx, ry), Y(rx, ry), X(x1, y1), Y(x1, y1), X(x2, y2), Y(x2, y2), X(x3, y3), Y(x3, y3)]
      let steps = fixedSteps
      if (!steps) {
        // Second difference of the control points bounds the distance curve ↔ polyline.
        const d = Math.max(
          Math.hypot(p[0] - 2 * p[2] + p[4], p[1] - 2 * p[3] + p[5]),
          Math.hypot(p[2] - 2 * p[4] + p[6], p[3] - 2 * p[5] + p[7]),
        )
        steps = Math.max(1, Math.min(48, Math.ceil(Math.sqrt((0.75 * d) / tolerance))))
      }
      const straight = steps === 1
      for (let s = 1; s <= steps; s++) {
        const t = s / steps
        const u = 1 - t
        const a = u * u * u
        const b = 3 * u * u * t
        const e = 3 * u * t * t
        const f = t * t * t
        k.pts.push(a * p[0] + b * p[2] + e * p[4] + f * p[6], a * p[1] + b * p[3] + e * p[5] + f * p[7])
        k.curved.push(!straight)
      }
      rx = x3
      ry = y3
    } else if (op === DRAW.closePath) {
      if (c) {
        const k = c as Contour
        k.closed = true
        // After a close the next segment starts at the contour's first point.
        const [x0, y0] = k.pts
        c = null
        const next: Contour = { pts: [x0, y0], closed: false, curved: [] }
        // Only becomes real if something is drawn from it.
        const peek = data[i]
        if (peek === DRAW.lineTo || peek === DRAW.curveTo || peek === DRAW.quadraticCurveTo) {
          c = next
          out.push(next)
        }
      }
    } else break
  }
  return out
}

function boxOf(contours: Contour[]): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const c of contours)
    for (let i = 0; i < c.pts.length; i += 2) {
      if (c.pts[i] < b[0]) b[0] = c.pts[i]
      if (c.pts[i] > b[2]) b[2] = c.pts[i]
      if (c.pts[i + 1] < b[1]) b[1] = c.pts[i + 1]
      if (c.pts[i + 1] > b[3]) b[3] = c.pts[i + 1]
    }
  return b
}
const intersect = (a: Box, b: Box): Box => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]

/** Segment ∩ box (Liang–Barsky); null when it is all outside. */
export function clipSegment(x1: number, y1: number, x2: number, y2: number, b: Box): Box | null {
  if (x1 >= b[0] && x1 <= b[2] && x2 >= b[0] && x2 <= b[2] && y1 >= b[1] && y1 <= b[3] && y2 >= b[1] && y2 <= b[3]) return [x1, y1, x2, y2]
  const dx = x2 - x1
  const dy = y2 - y1
  let t0 = 0
  let t1 = 1
  for (const [p, q] of [
    [-dx, x1 - b[0]],
    [dx, b[2] - x1],
    [-dy, y1 - b[1]],
    [dy, b[3] - y1],
  ]) {
    if (p === 0) {
      if (q < 0) return null
    } else {
      const r = q / p
      if (p < 0) {
        if (r > t1) return null
        if (r > t0) t0 = r
      } else {
        if (r < t0) return null
        if (r < t1) t1 = r
      }
    }
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy]
}

/** Polygon ∩ box (Sutherland–Hodgman). */
function clipPolygon(pts: number[], b: Box): number[] {
  let cur = pts
  for (let side = 0; side < 4 && cur.length; side++) {
    const axis = side % 2
    const limit = b[side]
    const keep = side < 2 ? (v: number) => v >= limit : (v: number) => v <= limit
    const next: number[] = []
    for (let i = 0; i < cur.length; i += 2) {
      const j = (i + 2) % cur.length
      const a = [cur[i], cur[i + 1]]
      const c = [cur[j], cur[j + 1]]
      const ina = keep(a[axis])
      if (ina) next.push(a[0], a[1])
      if (ina !== keep(c[axis])) {
        const t = (limit - a[axis]) / (c[axis] - a[axis])
        next.push(a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1]))
      }
    }
    cur = next
  }
  return cur
}

function signedArea(p: number[]) {
  let a = 0
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    a += p[i] * p[j + 1] - p[j] * p[i + 1]
  }
  return a / 2
}
function inside(x: number, y: number, p: number[]) {
  let r = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) r = !r
  return r
}

export interface Mesh {
  pts: number[]
  index: number[]
}

/** Triangles of a filled path, with its holes (letters like "o", hollow columns…). */
export function triangulate(polygons: number[][], evenOdd: boolean): Mesh {
  const list = polygons
    .map((p) => {
      // Drop repeated points: they break the triangulation.
      const q: number[] = []
      for (let i = 0; i < p.length; i += 2) {
        const k = q.length
        if (k && Math.abs(q[k - 2] - p[i]) + Math.abs(q[k - 1] - p[i + 1]) < 1e-9) continue
        q.push(p[i], p[i + 1])
      }
      if (q.length > 2 && Math.abs(q[0] - q[q.length - 2]) + Math.abs(q[1] - q[q.length - 1]) < 1e-9) q.length -= 2
      return { p: q, area: signedArea(q) }
    })
    .filter((c) => c.p.length >= 6 && Math.abs(c.area) > 1e-12)
    .sort((a, b) => Math.abs(b.area) - Math.abs(a.area))
    .map((c) => ({ ...c, parent: -1, winding: 0, depth: 0, filled: false, holes: [] as number[][] }))
  const nest = list.length <= 3000
  list.forEach((c, i) => {
    if (nest)
      for (let j = i - 1; j >= 0; j--)
        // Two points, so a corner touching the outer shape does not decide alone.
        if (inside((c.p[0] + c.p[2]) / 2, (c.p[1] + c.p[3]) / 2, list[j].p) && inside(c.p[4], c.p[5], list[j].p)) {
          c.parent = j
          break
        }
    const up = c.parent >= 0 ? list[c.parent] : null
    c.winding = (up?.winding ?? 0) + Math.sign(c.area)
    c.depth = (up?.depth ?? 0) + 1
    c.filled = evenOdd ? c.depth % 2 === 1 : c.winding !== 0
    if (!c.filled && up?.filled) {
      let owner = c.parent
      // The hole belongs to the shape that started the fill.
      while (list[owner].parent >= 0 && list[list[owner].parent].filled) owner = list[owner].parent
      list[owner].holes.push(c.p)
    }
  })
  const out: Mesh = { pts: [], index: [] }
  for (const c of list) {
    if (!c.filled || (c.parent >= 0 && list[c.parent].filled)) continue
    const base = out.pts.length / 2
    const vec = (p: number[]) => Array.from({ length: p.length / 2 }, (_, i) => new Vector2(p[i * 2], p[i * 2 + 1]))
    for (const t of ShapeUtils.triangulateShape(vec(c.p), c.holes.map(vec))) out.index.push(base + t[0], base + t[1], base + t[2])
    for (const p of [c.p, ...c.holes]) for (const v of p) out.pts.push(v)
  }
  return out
}

/** Outline that cuts what is drawn (a view's crop, a hatch's region) when it is not a box. */
interface ClipShape {
  polygons: number[][]
  evenOdd: boolean
  /** Triangles of the shape, made only when a fill needs them */
  mesh?: Mesh
}

const isBox = (c: Contour[]) => {
  if (c.length !== 1) return false
  const p = c[0].pts
  if (p.length < 8 || p.length > 10) return false
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    if (Math.abs(p[i] - p[j]) > 0.01 && Math.abs(p[i + 1] - p[j + 1]) > 0.01) return false
  }
  return true
}

function insideShape(x: number, y: number, c: ClipShape) {
  let w = 0
  let cross = 0
  for (const p of c.polygons)
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if (p[i + 1] > y === p[j + 1] > y || x >= ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) continue
      cross++
      w += p[i + 1] > p[j + 1] ? 1 : -1
    }
  return c.evenOdd ? cross % 2 === 1 : w !== 0
}

/** Pieces of a segment that are inside the shape. */
export function clipToShape(s: Box, c: ClipShape): Box[] {
  const [x1, y1, x2, y2] = s
  const dx = x2 - x1
  const dy = y2 - y1
  const cuts = [0, 1]
  for (const p of c.polygons)
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length
      const ex = p[j] - p[i]
      const ey = p[j + 1] - p[i + 1]
      const d = dx * ey - dy * ex
      if (Math.abs(d) < 1e-12) continue
      const t = ((p[i] - x1) * ey - (p[i + 1] - y1) * ex) / d
      const u = ((p[i] - x1) * dy - (p[i + 1] - y1) * dx) / d
      if (t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t)
    }
  cuts.sort((a, b) => a - b)
  const out: Box[] = []
  let from = -1
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]]
    if (b - a < 1e-9) continue
    const t = (a + b) / 2
    // A line drawn exactly over the outline counts as inside.
    const off = 0.02 / Math.max(Math.hypot(dx, dy), 1e-9)
    const [px, py] = [x1 + t * dx, y1 + t * dy]
    const [nx, ny] = [-dy * off, dx * off]
    const keep = insideShape(px + nx, py + ny, c) || insideShape(px - nx, py - ny, c)
    if (keep && from < 0) from = a
    if (!keep && from >= 0) {
      out.push([x1 + from * dx, y1 + from * dy, x1 + a * dx, y1 + a * dy])
      from = -1
    }
  }
  if (from >= 0) out.push([x1 + from * dx, y1 + from * dy, x2, y2])
  return out
}

/** Mesh ∩ shape: every triangle cut by every triangle of the shape. */
function clipMesh(m: Mesh, c: ClipShape): Mesh {
  c.mesh ??= triangulate(c.polygons, c.evenOdd)
  const k = c.mesh
  if ((m.index.length / 3) * (k.index.length / 3) > 3_000_000) return m
  const tri = (q: Mesh, i: number) => [0, 1, 2].flatMap((n) => [q.pts[q.index[i + n] * 2], q.pts[q.index[i + n] * 2 + 1]])
  const boxes = Array.from({ length: k.index.length / 3 }, (_, i) => {
    const t = tri(k, i * 3)
    if (signedArea(t) < 0) [t[2], t[3], t[4], t[5]] = [t[4], t[5], t[2], t[3]]
    return { t, x0: Math.min(t[0], t[2], t[4]), x1: Math.max(t[0], t[2], t[4]), y0: Math.min(t[1], t[3], t[5]), y1: Math.max(t[1], t[3], t[5]) }
  })
  const out: Mesh = { pts: [], index: [] }
  for (let i = 0; i < m.index.length; i += 3) {
    const a = tri(m, i)
    const [x0, x1, y0, y1] = [Math.min(a[0], a[2], a[4]), Math.max(a[0], a[2], a[4]), Math.min(a[1], a[3], a[5]), Math.max(a[1], a[3], a[5])]
    for (const b of boxes) {
      if (b.x0 > x1 || b.x1 < x0 || b.y0 > y1 || b.y1 < y0) continue
      let cur = a
      for (let e = 0; e < 6 && cur.length; e += 2) {
        const [ax, ay, bx, by] = [b.t[e], b.t[e + 1], b.t[(e + 2) % 6], b.t[(e + 3) % 6]]
        const side = (x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax)
        const next: number[] = []
        for (let v = 0; v < cur.length; v += 2) {
          const w = (v + 2) % cur.length
          const d1 = side(cur[v], cur[v + 1])
          const d2 = side(cur[w], cur[w + 1])
          if (d1 >= 0) next.push(cur[v], cur[v + 1])
          if (d1 >= 0 !== d2 >= 0) {
            const t = d1 / (d1 - d2)
            next.push(cur[v] + t * (cur[w] - cur[v]), cur[v + 1] + t * (cur[w + 1] - cur[v + 1]))
          }
        }
        cur = next
      }
      if (cur.length < 6) continue
      const base = out.pts.length / 2
      out.pts.push(...cur)
      for (let v = 1; v + 1 < cur.length / 2; v++) out.index.push(base, base + v, base + v + 1)
    }
  }
  return out
}

interface PdfFont {
  loadedName: string
  fontMatrix?: number[]
  isType3Font?: boolean
  charProcOperatorList?: Map<string, OperatorList> | Record<string, OperatorList>
}
interface Glyph {
  fontChar: string
  width: number
  isSpace?: boolean
  isInFont?: boolean
  operatorListId?: string
  accent?: { fontChar: string; offset: { x: number; y: number } }
}

interface State {
  ctm: Matrix
  clip: Box
  shapes: ClipShape[]
  stroke: Rgb | null
  /** Null: pattern or transparent (only the outline is kept) */
  fill: Rgb | null
  /** Opacity of fills and strokes */
  fillAlpha: number
  strokeAlpha: number
  width: number
  dash: number[]
  phase: number
  font: PdfFont | null
  size: number
  charSpacing: number
  wordSpacing: number
  hScale: number
  leading: number
  rise: number
  mode: number
  textMatrix: Matrix | null
  x: number
  y: number
  lineX: number
  lineY: number
}

/** Strokes of a hatch are closer than this on paper (1.2 mm); stair treads are farther apart. */
const HATCH_GAP = 3.5
const HATCH_RUN = 8

/**
 * Hatches (brick, concrete, tile…) come as long runs of parallel strokes, very close to each
 * other. Their ends touch the wall's face everywhere, and would steal every snap from it.
 */
export function markHatches(p: Float32Array, kinds: number[]) {
  let from = 0
  const end = (to: number) => {
    if (to - from >= HATCH_RUN) for (let i = from; i < to; i++) kinds[i] = SEG.dash
    from = to
  }
  for (let i = 0; i < kinds.length; i++) {
    if (kinds[i] !== SEG.line) {
      end(i)
      from = i + 1
      continue
    }
    if (i === from) continue
    const a = i * 4 - 4
    const b = i * 4
    const ax = p[a + 2] - p[a]
    const ay = p[a + 3] - p[a + 1]
    const bx = p[b + 2] - p[b]
    const by = p[b + 3] - p[b + 1]
    const la = Math.hypot(ax, ay)
    const lb = Math.hypot(bx, by)
    const gap = Math.abs((p[b] - p[a]) * ay - (p[b + 1] - p[a + 1]) * ax) / la
    // Neighbours in the hatch lie side by side: their middles are close too.
    const apart = Math.hypot(p[b] + p[b + 2] - p[a] - p[a + 2], p[b + 1] + p[b + 3] - p[a + 1] - p[a + 3]) / 2
    // Coordinates are rounded in the file: short strokes are only roughly parallel.
    const tilt = Math.max(0.012, 0.25 / Math.min(la, lb))
    if (Math.abs(ax * by - ay * bx) > la * lb * tilt || gap > HATCH_GAP || gap < 0.1 || apart > HATCH_GAP * 2 + Math.max(la, lb)) end(i)
  }
  end(kinds.length)
}

/** Farthest a flattened curve may be from the true one, in points (0.007 mm of paper). */
const TOLERANCE = 0.02
/** Strokes wider than this are drawn with their width; thinner ones are plain lines. */
const WIDE = 2.2
const LIMIT = 3_000_000

export function extractVectors(list: OperatorList, viewport: Matrix, page: { width: number; height: number }, env: Env): PdfVectors {
  const pos = new Floats()
  const col: number[] = []
  const kinds: number[] = []
  const fillPos = new Floats()
  const fillCol: number[] = []
  const fillIdx: number[] = []
  const centers = new Floats()
  const glyphs = new Map<string, Mesh | null>()

  let s: State = {
    ctm: viewport.slice(0, 6) as Matrix,
    clip: [0, 0, page.width, page.height],
    shapes: [],
    stroke: BLACK,
    fill: BLACK,
    fillAlpha: 1,
    strokeAlpha: 1,
    width: 1,
    dash: [],
    phase: 0,
    font: null,
    size: 0,
    charSpacing: 0,
    wordSpacing: 0,
    hScale: 1,
    leading: 0,
    rise: 0,
    mode: 0,
    textMatrix: null,
    x: 0,
    y: 0,
    lineX: 0,
    lineY: 0,
  }
  const initial = { ...s }
  const stack: State[] = []
  const layers: boolean[] = []
  let visible = true
  let pendingClip: 'nonzero' | 'evenodd' | null = null

  /** What the current crops leave of a segment. */
  const cut = (x1: number, y1: number, x2: number, y2: number): Box[] => {
    const c = clipSegment(x1, y1, x2, y2, s.clip)
    if (!c) return []
    let parts = [c]
    for (const shape of s.shapes) parts = parts.flatMap((p) => clipToShape(p, shape))
    return parts
  }

  const seg = (x1: number, y1: number, x2: number, y2: number, color: Rgb, kind: number) => {
    if (kinds.length >= LIMIT || Math.abs(x1 - x2) + Math.abs(y1 - y2) < 1e-6) return
    for (const c of cut(x1, y1, x2, y2)) {
      pos.push4(c[0], c[1], c[2], c[3])
      col.push(color[0], color[1], color[2])
      kinds.push(kind)
    }
  }

  /** Coarse map of where something was painted: a white fill only matters over it. */
  const PAINT = 4
  const painted = new Set<number>()
  const columns = Math.ceil(page.width / PAINT) + 2
  const cellsOf = function* (m: Mesh) {
    for (let i = 0; i < m.index.length; i += 3) {
      const [a, b, c] = [m.index[i] * 2, m.index[i + 1] * 2, m.index[i + 2] * 2]
      const x0 = Math.min(m.pts[a], m.pts[b], m.pts[c])
      const x1 = Math.max(m.pts[a], m.pts[b], m.pts[c])
      const y0 = Math.min(m.pts[a + 1], m.pts[b + 1], m.pts[c + 1])
      const y1 = Math.max(m.pts[a + 1], m.pts[b + 1], m.pts[c + 1])
      for (let y = Math.floor(y0 / PAINT); y <= Math.floor(y1 / PAINT); y++) for (let x = Math.floor(x0 / PAINT); x <= Math.floor(x1 / PAINT); x++) yield y * columns + x
    }
  }

  const mesh = (m: Mesh, color: Rgb, letter = false) => {
    for (const shape of s.shapes) if (m.index.length) m = clipMesh(m, shape)
    if (!m.index.length) return
    if (isWhite(color)) {
      // White over bare paper is nothing (and would cover the model); over a dark fill it shows.
      let seen = false
      for (const c of cellsOf(m))
        if (painted.has(c)) {
          seen = true
          break
        }
      if (!seen) return
    } else if (!letter) for (const c of cellsOf(m)) painted.add(c)
    const base = fillPos.n / 2
    for (let i = 0; i < m.pts.length; i += 2) {
      fillPos.push2(m.pts[i], m.pts[i + 1])
      fillCol.push(color[0], color[1], color[2])
    }
    for (const i of m.index) fillIdx.push(base + i)
  }

  const fillContours = (contours: Contour[], color: Rgb, evenOdd: boolean) => {
    const b = boxOf(contours)
    const c = s.clip
    if (b[0] > c[2] || b[2] < c[0] || b[1] > c[3] || b[3] < c[1]) return
    const cut = b[0] < c[0] || b[1] < c[1] || b[2] > c[2] || b[3] > c[3]
    mesh(triangulate(contours.map((k) => (cut ? clipPolygon(k.pts, c) : k.pts)), evenOdd), color)
  }

  /** Stroke with real thickness (column outlines, sheet borders). */
  const wide = (x1: number, y1: number, x2: number, y2: number, w: number, color: Rgb) => {
    const c = clipSegment(x1, y1, x2, y2, s.clip)
    if (!c) return
    const len = Math.hypot(c[2] - c[0], c[3] - c[1])
    if (len < 1e-6) return
    const nx = (-(c[3] - c[1]) / len) * (w / 2)
    const ny = ((c[2] - c[0]) / len) * (w / 2)
    mesh({ pts: [c[0] + nx, c[1] + ny, c[2] + nx, c[3] + ny, c[2] - nx, c[3] - ny, c[0] - nx, c[1] - ny], index: [0, 1, 2, 0, 2, 3] }, color)
  }

  const strokeContours = (contours: Contour[], color: Rgb, close: boolean, scale: number, width: number) => {
    const dash = s.dash.map((d) => Math.abs(d) * scale)
    const period = dash.reduce((a, d) => a + d, 0)
    // Dashes too small to be seen are a solid line.
    const dashed = dash.length > 0 && period > 0.35
    const w = width * scale
    for (const c of contours) {
      const p = c.pts
      const n = p.length / 2
      const count = close || c.closed ? n : n - 1
      let k = 0
      let left = 0
      let on = true
      if (dashed) {
        let ph = (((s.phase * scale) % (period * 2)) + period * 2) % (period * 2)
        while (ph >= dash[k % dash.length]) {
          ph -= dash[k % dash.length]
          k++
        }
        on = k % 2 === 0
        left = dash[k % dash.length] - ph
      }
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % n
        const [x1, y1, x2, y2] = [p[i * 2], p[i * 2 + 1], p[j * 2], p[j * 2 + 1]]
        const curved = c.curved[i] ?? false
        const len = Math.hypot(x2 - x1, y2 - y1)
        if (!dashed || len / period > 20000) {
          seg(x1, y1, x2, y2, color, curved ? SEG.curve : SEG.line)
          if (w > WIDE) wide(x1, y1, x2, y2, w, color)
          continue
        }
        if (!curved) seg(x1, y1, x2, y2, color, SEG.hidden)
        let at = 0
        while (at < len) {
          const step = Math.min(left, len - at)
          if (on && step > 0) {
            const a = at / len
            const b = (at + step) / len
            const q = [x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b] as const
            seg(...q, color, curved ? SEG.curve : SEG.dash)
            if (w > WIDE) wide(...q, w, color)
          }
          at += step
          left -= step
          if (left <= 1e-9) {
            k++
            on = k % 2 === 0
            left = dash[k % dash.length]
            if (left <= 0) {
              k++
              on = !on
              left = dash[k % dash.length] || period
            }
          }
        }
      }
    }
  }

  /** A closed path made only of curves, as wide as tall, all points at the same radius. */
  const circleCenter = (c: Contour) => {
    if (c.pts.length < 16 || !c.curved.every(Boolean)) return
    const [x0, y0, x1, y1] = boxOf([c])
    const r = (x1 - x0) / 2
    if (r < 0.5 || Math.abs(x1 - x0 - (y1 - y0)) > r * 0.02) return
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    if (Math.hypot(c.pts[0] - c.pts[c.pts.length - 2], c.pts[1] - c.pts[c.pts.length - 1]) > r * 0.02) return
    for (let i = 0; i < c.pts.length; i += 2) if (Math.abs(Math.hypot(c.pts[i] - cx, c.pts[i + 1] - cy) - r) > r * 0.02) return
    if (cx >= s.clip[0] && cx <= s.clip[2] && cy >= s.clip[1] && cy <= s.clip[3]) centers.push2(cx, cy)
  }

  const glyphMesh = (font: PdfFont, char: string): Mesh | null => {
    const key = `${font.loadedName}_path_${char}`
    const hit = glyphs.get(key)
    if (hit !== undefined) return hit
    const data = (env.getObject(key) as { path?: ArrayLike<number> } | null)?.path
    const m = data?.length
      ? triangulate(
          flatten(data, [1, 0, 0, 1, 0, 0], 0, 5).map((c) => c.pts),
          false,
        )
      : null
    glyphs.set(key, m)
    return m
  }

  const drawGlyph = (m: Mesh, t: Matrix, color: Rgb) => {
    const pts = new Array<number>(m.pts.length)
    for (let i = 0; i < m.pts.length; i += 2) {
      pts[i] = t[0] * m.pts[i] + t[2] * m.pts[i + 1] + t[4]
      pts[i + 1] = t[1] * m.pts[i] + t[3] * m.pts[i + 1] + t[5]
    }
    const [x0, y0, x1, y1] = boxOf([{ pts, closed: true, curved: [] }])
    // Letters cut by the edge of a view stay whole when their middle is inside it.
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]
    if (cx < s.clip[0] || cx > s.clip[2] || cy < s.clip[1] || cy > s.clip[3]) return
    const keep = s.shapes
    if (keep.some((c) => !insideShape(cx, cy, c))) return
    s.shapes = []
    mesh({ pts, index: m.index }, color, true)
    s.shapes = keep
  }

  const showText = (items: (Glyph | number)[], depth: number) => {
    const font = s.font
    if (!font || !s.size) return
    const dir = s.size < 0 ? -1 : 1
    const size = Math.abs(s.size)
    const h = s.hScale * dir
    const fm = font.fontMatrix ?? [0.001, 0, 0, 0.001, 0, 0]
    let base = s.textMatrix ? multiply(s.ctm, s.textMatrix) : s.ctm
    base = multiply(base, [h, 0, 0, dir, s.x, s.y + s.rise])
    // 3 = invisible (text recognized over a scan), 7 = clip only.
    const color = s.mode === 1 || s.mode === 5 ? over(s.stroke, s.strokeAlpha) : over(s.fill, s.fillAlpha)
    const shown = visible && color && s.mode !== 3 && s.mode !== 7
    let x = 0
    for (const g of items) {
      if (typeof g === 'number') {
        x -= (g * size) / 1000
        continue
      }
      if (!g) continue
      const at = multiply(base, [1, 0, 0, 1, x, 0])
      if (shown) {
        if (font.isType3Font) {
          const procs = font.charProcOperatorList
          const proc = procs instanceof Map ? procs.get(g.operatorListId ?? '') : procs?.[g.operatorListId ?? '']
          if (proc && depth < 4) {
            const keep = s
            s = { ...s, ctm: multiply(multiply(at, [size, 0, 0, size, 0, 0]), fm as Matrix), textMatrix: null }
            run(proc, depth + 1)
            s = keep
          }
        } else if (g.isInFont !== false) {
          const m = glyphMesh(font, g.fontChar)
          if (m) drawGlyph(m, multiply(at, [size, 0, 0, size, 0, 0]), color)
          if (g.accent) {
            const a = glyphMesh(font, g.accent.fontChar)
            if (a) drawGlyph(a, multiply(at, [size, 0, 0, size, size * g.accent.offset.x, size * g.accent.offset.y]), color)
          }
        }
      }
      x += g.width * size * fm[0] + ((g.isSpace ? s.wordSpacing : 0) + s.charSpacing) * dir
    }
    s.x += x * h
  }

  const path = (args: unknown[]) => {
    const paint = args[0] as number
    const data = (args[1] as (ArrayLike<number> | null)[] | null)?.[0]
    if (data?.length) {
      const scale = Math.sqrt(Math.abs(s.ctm[0] * s.ctm[3] - s.ctm[1] * s.ctm[2]))
      const contours = flatten(data, s.ctm, TOLERANCE)
      const fills = FILLS.has(paint)
      const strokes = STROKES.has(paint)
      const fill = over(s.fill, s.fillAlpha)
      const stroke = over(s.stroke, s.strokeAlpha)
      if (visible && fills && fill) {
        fillContours(contours, fill, EVEN_ODD.has(paint))
        // Its outline too: a sliver thinner than a pixel must not vanish when zoomed out.
        if (!strokes && !isWhite(fill)) for (const c of contours) outline(c, fill)
      } else if (visible && fills && !s.fill && s.fillAlpha > 0.02 && !strokes) for (const c of contours) outline(c, [120, 120, 120])
      if (visible && strokes && stroke && !isWhite(stroke)) strokeContours(contours, stroke, CLOSES.has(paint), scale, s.width)
      if (visible && (fills || strokes)) for (const c of contours) circleCenter(c)
      if (pendingClip) {
        s.clip = intersect(s.clip, boxOf(contours))
        const polygons = contours.filter((c) => c.pts.length >= 6).map((c) => c.pts)
        const size = polygons.reduce((n, p) => n + p.length, 0)
        if (!isBox(contours) && polygons.length && size < 4000)
          s.shapes = [...s.shapes, { polygons, evenOdd: pendingClip === 'evenodd' }]
      }
    }
    pendingClip = null
  }
  const outline = (c: Contour, color: Rgb) => {
    const n = c.pts.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      seg(c.pts[i * 2], c.pts[i * 2 + 1], c.pts[j * 2], c.pts[j * 2 + 1], color, c.curved[i] ? SEG.curve : SEG.line)
    }
  }
  const clipTo = (bbox: unknown, m: Matrix) => {
    if (!bbox) return
    const [x0, y0, x1, y1] = Array.from(bbox as ArrayLike<number>)
    const xs: number[] = []
    const ys: number[] = []
    for (const [x, y] of [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ]) {
      xs.push(m[0] * x + m[2] * y + m[4])
      ys.push(m[1] * x + m[3] * y + m[5])
    }
    s.clip = intersect(s.clip, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)])
  }
  const push = () => stack.push({ ...s })
  const pop = () => {
    const st = stack.pop()
    if (st) s = st
  }
  const moveText = (x: number, y: number) => {
    s.x = s.lineX += x
    s.y = s.lineY += y
  }

  function run({ fnArray, argsArray }: OperatorList, depth: number) {
    /** Depth inside a soft-mask group: it is a mask, not part of the drawing. */
    let mask = 0
    for (let i = 0; i < fnArray.length; i++) {
      const fn = fnArray[i]
      const args = (argsArray[i] ?? []) as unknown[]
      if (mask) {
        if (fn === OP.beginGroup) mask++
        else if (fn === OP.endGroup) mask--
        continue
      }
      switch (fn) {
        case OP.save:
          push()
          break
        case OP.restore:
          pop()
          break
        case OP.transform: {
          const m = asMatrix(args)
          if (m) s.ctm = multiply(s.ctm, m)
          break
        }
        case OP.formBegin: {
          push()
          const m = asMatrix(args[0])
          if (m) s.ctm = multiply(s.ctm, m)
          clipTo(args[1], s.ctm)
          break
        }
        case OP.formEnd:
          pop()
          break
        case OP.beginGroup: {
          const g = args[0] as { matrix?: unknown; bbox?: unknown; smask?: unknown } | undefined
          if (g?.smask) {
            mask = 1
            break
          }
          push()
          const m = asMatrix(g?.matrix)
          clipTo(g?.bbox, m ? multiply(s.ctm, m) : s.ctm)
          break
        }
        case OP.endGroup:
          pop()
          break
        case OP.beginAnnotation: {
          // Marks added on the PDF (notes, dimensions of a reviewer): from the page's own space.
          push()
          s = { ...initial }
          clipTo(args[1], s.ctm)
          for (const a of [args[2], args[3]]) {
            const m = asMatrix(a)
            if (m) s.ctm = multiply(s.ctm, m)
          }
          break
        }
        case OP.endAnnotation:
          pop()
          break
        case OP.beginMarkedContent:
        case OP.beginMarkedContentProps:
          layers.push(fn !== OP.beginMarkedContentProps || args[0] !== 'OC' || (env.isVisible?.(args[1]) ?? true))
          visible = layers.every(Boolean)
          break
        case OP.endMarkedContent:
          layers.pop()
          visible = layers.every(Boolean)
          break
        case OP.setLineWidth:
          s.width = args[0] as number
          break
        case OP.setDash:
          s.dash = Array.from((args[0] as ArrayLike<number>) ?? [])
          s.phase = (args[1] as number) || 0
          break
        case OP.setGState:
          for (const [key, value] of (args[0] as [string, unknown][] | undefined) ?? []) {
            if (key === 'ca') s.fillAlpha = value as number
            else if (key === 'CA') s.strokeAlpha = value as number
            else if (key === 'LW') s.width = value as number
            else if (key === 'D' && Array.isArray(value)) {
              s.dash = Array.from((value[0] as ArrayLike<number>) ?? [])
              s.phase = (value[1] as number) || 0
            } else if (key === 'Font' && Array.isArray(value)) {
              s.font = (env.getObject(value[0] as string) as PdfFont | null) ?? null
              s.size = value[1] as number
            }
          }
          break
        case OP.setStrokeRGBColor:
          s.stroke = hexToRgb(args[0])
          break
        case OP.setFillRGBColor:
          s.fill = hexToRgb(args[0])
          break
        case OP.setStrokeColorN:
          s.stroke = BLACK
          break
        case OP.setFillColorN:
        case OP.setFillTransparent:
          s.fill = null
          break
        case OP.setStrokeTransparent:
          s.stroke = null
          break
        case OP.clip:
        case OP.eoClip:
          pendingClip = fn === OP.clip ? 'nonzero' : 'evenodd'
          break
        case OP.constructPath:
          path(args)
          break
        case OP.beginText:
          s.textMatrix = null
          s.x = s.y = s.lineX = s.lineY = 0
          break
        case OP.setCharSpacing:
          s.charSpacing = args[0] as number
          break
        case OP.setWordSpacing:
          s.wordSpacing = args[0] as number
          break
        case OP.setHScale:
          s.hScale = (args[0] as number) / 100
          break
        case OP.setLeading:
          s.leading = -(args[0] as number)
          break
        case OP.setFont:
          s.font = (env.getObject(args[0] as string) as PdfFont | null) ?? null
          s.size = args[1] as number
          break
        case OP.setTextRenderingMode:
          s.mode = args[0] as number
          break
        case OP.setTextRise:
          s.rise = args[0] as number
          break
        case OP.moveText:
          moveText(args[0] as number, args[1] as number)
          break
        case OP.setLeadingMoveText:
          s.leading = args[1] as number
          moveText(args[0] as number, args[1] as number)
          break
        case OP.setTextMatrix:
          s.textMatrix = asMatrix(args[0]) ?? asMatrix(args)
          s.x = s.y = s.lineX = s.lineY = 0
          break
        case OP.nextLine:
          moveText(0, s.leading)
          break
        case OP.showText:
          showText(args[0] as (Glyph | number)[], depth)
          break
      }
    }
  }
  run(list, 0)

  const positions = pos.done()
  markHatches(positions, kinds)
  return {
    positions,
    colors: new Uint8Array(col),
    kinds: new Uint8Array(kinds),
    fillPositions: fillPos.done(),
    fillColors: new Uint8Array(fillCol),
    fillIndex: new Uint32Array(fillIdx),
    centers: centers.done(),
  }
}
