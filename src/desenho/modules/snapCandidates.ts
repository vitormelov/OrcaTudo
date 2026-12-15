import type { SnapCandidate, SnapKind, ExtraSnap } from '@/engine/snap'
import type { EditorState } from '@/store/editorStore'
import type { Vec2 } from '@/types'
import { edgesOf } from '@/modules/align'
import { getCachedVectors } from '@/services/underlayImages'
import { columnHeight } from '@/modules/structure/column'
import { visibilityNow } from '@/modules/viewRange'

/**
 * Snap references of the active level, like Revit's: every corner of a column, beam, wall,
 * footing or slab (endpoint), the middle of each face (midpoint), the column / footing /
 * pile center, and the faces themselves (nearest).
 */
export function sceneSnapCandidates(state: Pick<EditorState, 'levels' | 'activeLevelId' | 'elements' | 'draftVertices'>): SnapCandidate[] {
  const level = state.levels.find((l) => l.id === state.activeLevelId)
  const base = level?.elevation ?? 0
  const storyTop = base + (level?.height ?? 3)
  const out: SnapCandidate[] = state.draftVertices.map((point) => ({ point, heights: [base], kind: 'endpoint' }))
  for (const el of state.elements) {
    if (el.placement.levelId !== state.activeLevelId) continue
    // In plan, only what the view range shows (normal or light) gives snaps.
    if (visibilityNow(el) === 'hidden') continue
    const y = base + (el.placement.offset ?? 0)
    const p = el.props
    let heights: number[]
    switch (el.type) {
      case 'column':
        heights = [y, y + columnHeight(el, state.levels)]
        break
      case 'wall':
        heights = [y, y + Number(p.height ?? 2.8)]
        break
      case 'beam':
      case 'slab':
        heights = [y, storyTop]
        break
      default:
        heights = [y]
    }
    for (const e of edgesOf(el)) {
      out.push({ point: e.a, heights, kind: 'endpoint' })
      out.push({ point: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], heights, kind: 'midpoint' })
      out.push({ point: e.a, segmentTo: e.b, heights })
    }
    if (Array.isArray(p.position)) out.push({ point: p.position as Vec2, heights, kind: 'center' })
    if (Array.isArray(p.start) && Array.isArray(p.end)) {
      // Axis of beams and walls: its ends, its middle and the line itself.
      const a = p.start as Vec2
      const b = p.end as Vec2
      out.push({ point: a, heights, kind: 'endpoint' }, { point: b, heights, kind: 'endpoint' })
      out.push({ point: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], heights, kind: 'midpoint' })
      out.push({ point: a, segmentTo: b, heights })
    }
  }
  return out
}

/** Snaps on the lines of the PDF bases (vector) of the active level. */
export function underlaySnapper(state: Pick<EditorState, 'underlays' | 'activeLevelId'>): ExtraSnap | undefined {
  const bases = state.underlays.filter((u) => u.visible && u.vectorKey && u.levelId === state.activeLevelId)
  if (!bases.length) return undefined
  return (cursor, radius) => {
    let best: { point: Vec2; kind: SnapKind; distance: number; score: number } | null = null
    let nearest: { point: Vec2; distance: number } | null = null
    for (const u of bases) {
      const v = getCachedVectors(u.vectorKey!)
      if (!v) continue
      const m = u.metersPerPixel
      const rot = (u.rotation * Math.PI) / 180
      const cos = Math.cos(rot)
      const sin = Math.sin(rot)
      // World → image pixels (inverse of the base's placement).
      const wx = cursor[0] - u.position[0]
      const wz = cursor[1] - u.position[1]
      const lx = wx * cos - wz * sin
      const lz = wx * sin + wz * cos
      const cx = lx / m + u.pixelWidth / 2
      const cy = lz / m + u.pixelHeight / 2
      const r = radius / m
      const toWorld = (px: number, py: number): Vec2 => {
        const x = (px - u.pixelWidth / 2) * m
        const z = (py - u.pixelHeight / 2) * m
        return [u.position[0] + x * cos + z * sin, u.position[1] - x * sin + z * cos]
      }
      const pos = v.positions
      const midPenalty = r * (3 / 14)
      for (let i = 0; i < pos.length; i += 4) {
        const x1 = pos[i]
        const y1 = pos[i + 1]
        const x2 = pos[i + 2]
        const y2 = pos[i + 3]
        // Quick reject: segment's box far from the cursor.
        if (Math.min(x1, x2) > cx + r || Math.max(x1, x2) < cx - r || Math.min(y1, y2) > cy + r || Math.max(y1, y2) < cy - r) continue
        for (const [px, py, kind, pen] of [
          [x1, y1, 'endpoint', 0],
          [x2, y2, 'endpoint', 0],
          [(x1 + x2) / 2, (y1 + y2) / 2, 'midpoint', midPenalty],
        ] as const) {
          const d = Math.hypot(px - cx, py - cy)
          if (d < r && (!best || d + pen < best.score)) best = { point: toWorld(px, py), kind, distance: d * m, score: d + pen }
        }
        const dx = x2 - x1
        const dy = y2 - y1
        const len2 = dx * dx + dy * dy
        if (len2 < 1e-9) continue
        const t = Math.max(0, Math.min(1, ((cx - x1) * dx + (cy - y1) * dy) / len2))
        const d = Math.hypot(x1 + t * dx - cx, y1 + t * dy - cy)
        if (d < r * 0.6 && (!nearest || d * m < nearest.distance)) nearest = { point: toWorld(x1 + t * dx, y1 + t * dy), distance: d * m }
      }
    }
    if (best) return { point: best.point, kind: best.kind, distance: best.distance }
    if (nearest) return { point: nearest.point, kind: 'nearest', distance: nearest.distance }
    return null
  }
}
