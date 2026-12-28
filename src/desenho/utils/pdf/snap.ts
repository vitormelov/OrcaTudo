import type { PdfVectors } from './vectors.ts'

export interface VectorSnap {
  x: number
  y: number
  kind: 'endpoint' | 'intersection' | 'midpoint' | 'center' | 'nearest'
  distance: number
  /** Distance plus the handicap of its kind: ends win over crossings, middles and centers */
  score: number
}

/** Handicaps, as a share of the snap radius (same order as the model's snaps). */
const HANDICAP = { endpoint: 0, intersection: 1 / 14, midpoint: 3 / 14, center: 4 / 14, nearest: 0 }
/** Points (0.5 mm of paper) */
const CRUMB = 1.4
/**
 * Shorter than this (3 mm of paper) is a mark, like the tick of a dimension: what matters is
 * where it crosses the line, not its own ends.
 */
const MARK = 8.5
const MARK_HANDICAP = 6 / 14
/** Lines considered for crossings: the closest ones are enough. */
const CROSSING = 40

/** Best snap of a page's lines within `r` of (cx, cy), all in the page's units. */
export function snapToVectors(v: PdfVectors, cx: number, cy: number, r: number): VectorSnap | null {
  const p = v.positions
  let best: VectorSnap | null = null
  let nearest: VectorSnap | null = null
  const near: { o: number; d: number }[] = []
  const offer = (x: number, y: number, kind: VectorSnap['kind'], handicap: number = HANDICAP[kind]) => {
    const distance = Math.hypot(x - cx, y - cy)
    const score = distance + handicap * r
    if (distance < r && (!best || score < best.score - 1e-6)) best = { x, y, kind, distance, score }
  }
  for (let i = 0, o = 0; o < p.length; i++, o += 4) {
    const x1 = p[o]
    const x2 = p[o + 2]
    // Quick reject: the line's box is far from the cursor.
    if (x1 > cx + r ? x2 > cx + r : x1 < cx - r && x2 < cx - r) continue
    const y1 = p[o + 1]
    const y2 = p[o + 3]
    if (y1 > cy + r ? y2 > cy + r : y1 < cy - r && y2 < cy - r) continue
    const kind = v.kinds[i]
    if (kind === 2) continue
    const dx = x2 - x1
    const dy = y2 - y1
    const len2 = dx * dx + dy * dy
    if (len2 < 1e-9) continue
    const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / len2))
    const x = x1 + t * dx
    const y = y1 + t * dy
    const distance = Math.hypot(x - cx, y - cy)
    if (distance >= r) continue
    if (distance < r * 0.6 && (!nearest || distance < nearest.distance)) nearest = { x, y, kind: 'nearest', distance, score: distance }
    near.push({ o, d: distance })
    // Pieces of a curve, or crumbs under half a millimeter of paper: not corners of the drawing.
    if (kind === 1 || len2 < CRUMB * CRUMB) continue
    const mark = len2 < MARK * MARK ? MARK_HANDICAP : undefined
    offer(x1, y1, 'endpoint', mark)
    offer(x2, y2, 'endpoint', mark)
    offer((x1 + x2) / 2, (y1 + y2) / 2, 'midpoint', mark)
  }
  if (near.length > CROSSING) {
    near.sort((a, b) => a.d - b.d)
    near.length = CROSSING
  }
  for (let i = 0; i < near.length; i++)
    for (let j = i + 1; j < near.length; j++) {
      const a = near[i].o
      const b = near[j].o
      const ax = p[a + 2] - p[a]
      const ay = p[a + 3] - p[a + 1]
      const bx = p[b + 2] - p[b]
      const by = p[b + 3] - p[b + 1]
      const d = ax * by - ay * bx
      // Almost parallel lines cross nowhere useful.
      if (Math.abs(d) < 0.02 * Math.hypot(ax, ay) * Math.hypot(bx, by)) continue
      const t = ((p[b] - p[a]) * by - (p[b + 1] - p[a + 1]) * bx) / d
      const s = ((p[b] - p[a]) * ay - (p[b + 1] - p[a + 1]) * ax) / d
      if (t < -1e-4 || t > 1.0001 || s < -1e-4 || s > 1.0001) continue
      offer(p[a] + t * ax, p[a + 1] + t * ay, 'intersection')
    }
  for (let i = 0; i < v.centers.length; i += 2) offer(v.centers[i], v.centers[i + 1], 'center')
  return best ?? nearest
}
