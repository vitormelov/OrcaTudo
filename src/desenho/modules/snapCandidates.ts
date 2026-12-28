import type { SnapCandidate, SnapKind, ExtraSnap } from '@/engine/snap'
import type { EditorState } from '@/store/editorStore'
import type { Vec2 } from '@/types'
import { edgesOf } from '@/modules/align'
import { getCachedVectors } from '@/services/underlayImages'
import { columnHeight } from '@/modules/structure/column'
import { visibilityNow } from '@/modules/viewRange'
import { useEditorStore } from '@/store/editorStore'
import { useUnderlayTool } from '@/modules/underlay/tools'
import { snapToVectors } from '@/utils/pdf/snap'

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

/**
 * Snaps on the lines of the PDF bases of the active level, as in Revit: ends, crossings,
 * middles, centers of circles and any point along a line.
 */
export function underlaySnapper(state: Pick<EditorState, 'underlays' | 'activeLevelId' | 'activeToolId'>): ExtraSnap | undefined {
  // Placing a base: it must not snap to its own lines, only to the model and other bases.
  const moving = state.activeToolId === 'underlay.move' && useUnderlayTool.getState().first ? useEditorStore.getState().selectedUnderlayId : null
  const bases = state.underlays.filter((u) => u.visible && u.snap !== false && u.vectorKey && u.levelId === state.activeLevelId && u.id !== moving)
  if (!bases.length) return undefined
  return (cursor, radius) => {
    let best: PdfSnap | null = null
    for (const u of bases) {
      const v = getCachedVectors(u.vectorKey!)
      if (!v) continue
      const m = u.metersPerPixel
      const rot = (u.rotation * Math.PI) / 180
      const cos = Math.cos(rot)
      const sin = Math.sin(rot)
      // World → page (inverse of the base's placement).
      const wx = cursor[0] - u.position[0]
      const wz = cursor[1] - u.position[1]
      const hit = snapToVectors(v, (wx * cos - wz * sin) / m + u.pixelWidth / 2, (wx * sin + wz * cos) / m + u.pixelHeight / 2, radius / m)
      if (!hit) continue
      const score = hit.score * m
      if (best && (best.kind === 'nearest') === (hit.kind === 'nearest') ? best.score <= score : best && hit.kind === 'nearest') continue
      const x = (hit.x - u.pixelWidth / 2) * m
      const z = (hit.y - u.pixelHeight / 2) * m
      best = { point: [u.position[0] + x * cos + z * sin, u.position[1] - x * sin + z * cos], kind: hit.kind, distance: hit.distance * m, score }
    }
    return best
  }
}

interface PdfSnap {
  point: Vec2
  kind: SnapKind
  distance: number
  score: number
}
