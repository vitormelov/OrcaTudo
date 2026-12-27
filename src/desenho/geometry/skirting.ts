import type { Vec2 } from '@/types'

/*
 * Rodapé de um piso, lado a lado: where each side of the floor meets a wall, without the
 * doors. Pure numbers: used by the budget, the 3D and the marks on the drawing.
 */

export interface SkirtingWall {
  start: Vec2
  end: Vec2
  /** From the wall's axis to its finished face (m) */
  half: number
  /** Openings that reach the floor, in metres from the wall's start */
  gaps: [number, number][]
}

/** A piece of skirting on a side: metres from the side's first corner. */
export interface SkirtingSpan {
  from: number
  to: number
  /** From the side's line to the face of the wall, towards the inside of the floor (m) */
  inset: number
}

export interface FloorSide {
  index: number
  a: Vec2
  b: Vec2
  length: number
  /** Unit vector towards the inside of the floor */
  inward: Vec2
  /** Where there is a wall, doors taken out */
  spans: SkirtingSpan[]
  /** True when some wall runs along this side (even if it is all door) */
  wall: boolean
}

/** Slack between the side of the floor and the wall, beyond its thickness (m) */
const SLACK = 0.06
/** Pieces shorter than this are corners of a crossing wall, not a wall along the side */
const MIN = 0.05

export function floorSides(vertices: Vec2[], walls: SkirtingWall[]): FloorSide[] {
  let area = 0
  vertices.forEach(([x1, z1], i) => {
    const [x2, z2] = vertices[(i + 1) % vertices.length]
    area += x1 * z2 - x2 * z1
  })
  const turn = area >= 0 ? 1 : -1
  return vertices.map((a, index) => {
    const b = vertices[(index + 1) % vertices.length]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    const d: Vec2 = length > 0 ? [(b[0] - a[0]) / length, (b[1] - a[1]) / length] : [1, 0]
    const inward: Vec2 = [-d[1] * turn, d[0] * turn]
    const found = length > MIN ? walls.flatMap((w) => along(a, d, length, inward, w)) : []
    return {
      index,
      a,
      b,
      length,
      inward,
      wall: found.length > 0,
      spans: merge(found.flatMap((f) => cut(f.span, f.gaps))),
    }
  })
}

function along(a: Vec2, d: Vec2, length: number, inward: Vec2, w: SkirtingWall) {
  const rel = (p: Vec2): Vec2 => [p[0] - a[0], p[1] - a[1]]
  const dot = (p: Vec2, q: Vec2) => p[0] * q[0] + p[1] * q[1]
  const s = rel(w.start)
  const e = rel(w.end)
  const off = [dot(s, inward), dot(e, inward)]
  // Both ends of the wall on the line of the side: parallel and close enough.
  if (Math.max(Math.abs(off[0]), Math.abs(off[1])) > w.half + SLACK) return []
  if (Math.abs(off[0] - off[1]) > SLACK) return []
  const t0 = dot(s, d)
  const t1 = dot(e, d)
  const from = Math.max(0, Math.min(t0, t1))
  const to = Math.min(length, Math.max(t0, t1))
  if (to - from < MIN) return []
  const way = t1 >= t0 ? 1 : -1
  return [
    {
      span: { from, to, inset: Math.max(0, (off[0] + off[1]) / 2 + w.half) },
      gaps: w.gaps.map(([g0, g1]) => [t0 + way * g0, t0 + way * g1].sort((x, y) => x - y) as [number, number]),
    },
  ]
}

function cut(span: SkirtingSpan, gaps: [number, number][]): SkirtingSpan[] {
  let parts = [span]
  for (const [g0, g1] of gaps) {
    parts = parts.flatMap((p) => {
      if (g1 <= p.from || g0 >= p.to) return [p]
      return [
        { ...p, to: g0 },
        { ...p, from: g1 },
      ].filter((q) => q.to - q.from > 1e-3)
    })
  }
  return parts
}

/** Two walls over the same stretch are one piece of skirting. */
function merge(spans: SkirtingSpan[]): SkirtingSpan[] {
  const out: SkirtingSpan[] = []
  for (const s of [...spans].sort((x, y) => x.from - y.from)) {
    const last = out[out.length - 1]
    if (last && s.from < last.to - 1e-6) {
      if (s.to <= last.to) continue
      out.push({ ...s, from: last.to })
    } else out.push(s)
  }
  return out
}

/**
 * What a side gets. `mark`: true/false when chosen by hand; undefined follows the walls.
 * Chosen by hand on a side with no wall, it takes the whole side.
 */
export function sideSkirting(side: FloorSide, mark: boolean | undefined): SkirtingSpan[] {
  if (mark === false) return []
  if (side.wall) return side.spans
  return mark ? [{ from: 0, to: side.length, inset: 0 }] : []
}
