import type { Vec2 } from '@/types'

export function polygonArea(vertices: Vec2[]): number {
  if (vertices.length < 3) return 0
  let sum = 0
  for (let i = 0; i < vertices.length; i++) {
    const [x1, y1] = vertices[i]
    const [x2, y2] = vertices[(i + 1) % vertices.length]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) / 2
}

export function polygonPerimeter(vertices: Vec2[]): number {
  if (vertices.length < 2) return 0
  let sum = 0
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i]
    const b = vertices[(i + 1) % vertices.length]
    sum += Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  return sum
}

export function distance2(a: Vec2, b: Vec2): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

export function nearlyEqual(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) < eps
}

export function pointsEqual(a: Vec2, b: Vec2, eps = 0.01): boolean {
  return Math.hypot(a[0] - b[0], a[1] - b[1]) < eps
}

/** Segment intersection helpers for self-intersection validation */
function orient(p: Vec2, q: Vec2, r: Vec2): number {
  const val = (q[1] - p[1]) * (r[0] - q[0]) - (q[0] - p[0]) * (r[1] - q[1])
  if (nearlyEqual(val, 0)) return 0
  return val > 0 ? 1 : 2
}

function onSegment(p: Vec2, q: Vec2, r: Vec2): boolean {
  return (
    q[0] <= Math.max(p[0], r[0]) + 1e-9 &&
    q[0] >= Math.min(p[0], r[0]) - 1e-9 &&
    q[1] <= Math.max(p[1], r[1]) + 1e-9 &&
    q[1] >= Math.min(p[1], r[1]) - 1e-9
  )
}

function segmentsIntersect(p1: Vec2, q1: Vec2, p2: Vec2, q2: Vec2): boolean {
  const o1 = orient(p1, q1, p2)
  const o2 = orient(p1, q1, q2)
  const o3 = orient(p2, q2, p1)
  const o4 = orient(p2, q2, q1)

  if (o1 !== o2 && o3 !== o4) return true
  if (o1 === 0 && onSegment(p1, p2, q1)) return true
  if (o2 === 0 && onSegment(p1, q2, q1)) return true
  if (o3 === 0 && onSegment(p2, p1, q2)) return true
  if (o4 === 0 && onSegment(p2, q1, q2)) return true
  return false
}

export function isSelfIntersecting(vertices: Vec2[]): boolean {
  const n = vertices.length
  if (n < 4) return false
  for (let i = 0; i < n; i++) {
    const a1 = vertices[i]
    const a2 = vertices[(i + 1) % n]
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(i - j) <= 1) continue
      if (i === 0 && j === n - 1) continue
      const b1 = vertices[j]
      const b2 = vertices[(j + 1) % n]
      // Skip adjacent edges sharing a vertex when closing
      if ((j + 1) % n === i) continue
      if (segmentsIntersect(a1, a2, b1, b2)) {
        // Ignore shared endpoints of non-adjacent? already skipped neighbors
        if (pointsEqual(a1, b1) || pointsEqual(a1, b2) || pointsEqual(a2, b1) || pointsEqual(a2, b2)) {
          continue
        }
        return true
      }
    }
  }
  return false
}

export function centroid2(vertices: Vec2[]): Vec2 {
  if (vertices.length === 0) return [0, 0]
  let x = 0
  let y = 0
  for (const v of vertices) {
    x += v[0]
    y += v[1]
  }
  return [x / vertices.length, y / vertices.length]
}

/** Axis-aligned rectangle (4 corners) from two opposite corners */
export function rectangleFromCorners(a: Vec2, b: Vec2): Vec2[] {
  return [
    [a[0], a[1]],
    [b[0], a[1]],
    [b[0], b[1]],
    [a[0], b[1]],
  ]
}

/** Ray-casting point-in-polygon test (points on the edge count as inside, within eps). */
export function pointInPolygon(p: Vec2, vertices: Vec2[], eps = 0.01): boolean {
  const n = vertices.length
  if (n < 3) return false
  for (let i = 0; i < n; i++) {
    const a = vertices[i]
    const b = vertices[(i + 1) % n]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const len2 = dx * dx + dz * dz || 1
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2))
    if (Math.hypot(a[0] + t * dx - p[0], a[1] + t * dz - p[1]) < eps) return true
  }
  let inside = false
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, zi] = vertices[i]
    const [xj, zj] = vertices[j]
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}
