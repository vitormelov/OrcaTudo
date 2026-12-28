import type { Vec2, Vec3 } from '@/types'

export interface SnapOptions {
  baseStep?: number
  cameraDistance?: number
}

/**
 * Free movement like Revit: the cursor follows the mouse, rounded to 1 cm. Precision comes
 * from snapping to references (corners, wall axes, columns), not from a coarse grid.
 */
export const FREE_STEP = 0.01
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function getSnapStep(_cameraDistance: number, _baseStep = 1): number {
  return FREE_STEP
}

export function snapValue(value: number, step: number): number {
  // `|| 0` turns -0 into 0 so coordinates never display as "-0,00".
  return Math.round(value / step) * step || 0
}

export function snapPoint2(
  point: Vec2,
  cameraDistance = 30,
  baseStep = 1,
): Vec2 {
  const step = getSnapStep(cameraDistance, baseStep)
  return [snapValue(point[0], step), snapValue(point[1], step)]
}

export function snapWorldToGrid(
  world: Vec3,
  cameraDistance = 30,
  baseStep = 1,
): Vec2 {
  return snapPoint2([world[0], world[2]], cameraDistance, baseStep)
}

export function worldToGrid(world: Vec3): Vec2 {
  return [world[0], world[2]]
}

export function gridToWorld(grid: Vec2, y = 0): Vec3 {
  return [grid[0], y, grid[1]]
}

/** Like Revit's snaps: endpoint (corner), intersection, midpoint, center, nearest (on an edge), or free. */
export type SnapKind = 'grid' | 'endpoint' | 'intersection' | 'midpoint' | 'center' | 'nearest'

export interface SceneSnap {
  point: Vec2
  kind: SnapKind
}

/**
 * A snappable point (corner, midpoint, center) — or, with `segmentTo`, a snappable edge —
 * and the world heights where it is drawn (e.g. a column's base and top).
 */
export interface SnapCandidate {
  point: Vec2
  segmentTo?: Vec2
  heights: number[]
  kind?: 'endpoint' | 'midpoint' | 'center'
}

/** Projects a world point to screen pixels relative to the canvas (null if behind camera). */
export type ScreenProjector = (world: Vec3) => [number, number] | null

/** Extra snaps from the PDF bases: best hit within `radius` meters of the cursor. */
export type ExtraSnap = (cursor: Vec2, radius: number) => { point: Vec2; kind: SnapKind; distance: number } | null

const SNAP_PIXELS = 14
/** Revit order: an endpoint wins over a midpoint, which wins over a center. */
const PENALTY: Record<string, number> = { endpoint: 0, intersection: 1, midpoint: 3, center: 4 }

/**
 * Snap to the nearest reference under the cursor, measured on screen (so a column's top
 * corners snap as well as its base): corners first, then midpoints and centers, then any
 * point along an edge; otherwise free movement (1 cm).
 */
export function snapToScene(
  world: Vec3,
  cameraDistance: number,
  candidates: SnapCandidate[],
  screen?: { cursor: [number, number]; project: ScreenProjector },
  extra?: ExtraSnap,
): SceneSnap {
  if (!screen) {
    let best: SnapCandidate | null = null
    let bestDist = 0.2
    for (const c of candidates) {
      if (c.segmentTo) continue
      const d = Math.hypot(c.point[0] - world[0], c.point[1] - world[2])
      if (d < bestDist) {
        bestDist = d
        best = c
      }
    }
    if (best) return { point: [best.point[0], best.point[1]], kind: best.kind ?? 'endpoint' }
    return { point: snapWorldToGrid(world, cameraDistance), kind: 'grid' }
  }

  // Meters per pixel around the cursor, to compare PDF snaps (found in plan) with the rest.
  const p0 = screen.project(world)
  const p1 = screen.project([world[0] + 1, world[1], world[2]])
  const p2 = screen.project([world[0], world[1], world[2] + 1])
  const pxPerMeter = p0 && p1 && p2 ? Math.max(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), Math.hypot(p2[0] - p0[0], p2[1] - p0[1])) : 0

  let best: SceneSnap | null = null
  let bestScore = SNAP_PIXELS
  for (const c of candidates) {
    if (c.segmentTo) continue
    const penalty = PENALTY[c.kind ?? 'endpoint'] ?? 0
    for (const h of c.heights) {
      const p = screen.project([c.point[0], h, c.point[1]])
      if (!p) continue
      const score = Math.hypot(p[0] - screen.cursor[0], p[1] - screen.cursor[1]) + penalty
      if (score < bestScore) {
        bestScore = score
        best = { point: [c.point[0], c.point[1]], kind: c.kind ?? 'endpoint' }
      }
    }
  }
  const fromPdf = extra && pxPerMeter > 0 ? extra([world[0], world[2]], SNAP_PIXELS / pxPerMeter) : null
  if (fromPdf && fromPdf.kind !== 'nearest') {
    const score = fromPdf.distance * pxPerMeter + (PENALTY[fromPdf.kind] ?? 0)
    if (score < bestScore) {
      bestScore = score
      best = { point: fromPdf.point, kind: fromPdf.kind }
    }
  }
  if (best) return best

  const edge = snapToEdge(candidates, screen)
  if (edge) return { point: edge, kind: 'nearest' }
  if (fromPdf) return { point: fromPdf.point, kind: 'nearest' }
  return { point: snapWorldToGrid(world, cameraDistance), kind: 'grid' }
}

/** Nearest point on an edge (face, axis) under the cursor, rounded along it to 1 cm. */
function snapToEdge(
  candidates: SnapCandidate[],
  screen: { cursor: [number, number]; project: ScreenProjector },
): Vec2 | null {
  let best: Vec2 | null = null
  let bestPx = SNAP_PIXELS * 0.6
  for (const c of candidates) {
    const b = c.segmentTo
    if (!b) continue
    const a = c.point
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (length < 1e-6) continue
    for (const h of c.heights) {
      const pa = screen.project([a[0], h, a[1]])
      const pb = screen.project([b[0], h, b[1]])
      if (!pa || !pb) continue
      const dx = pb[0] - pa[0]
      const dy = pb[1] - pa[1]
      const len2 = dx * dx + dy * dy
      if (len2 < 1) continue
      const t = Math.max(0, Math.min(1, ((screen.cursor[0] - pa[0]) * dx + (screen.cursor[1] - pa[1]) * dy) / len2))
      const d = Math.hypot(pa[0] + t * dx - screen.cursor[0], pa[1] + t * dy - screen.cursor[1])
      if (d < bestPx) {
        bestPx = d
        const along = Math.min(length, snapValue(t * length, FREE_STEP))
        best = [a[0] + ((b[0] - a[0]) * along) / length, a[1] + ((b[1] - a[1]) * along) / length]
      }
    }
  }
  return best
}
