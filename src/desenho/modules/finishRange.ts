import type { ElementRecord, Level, Vec2 } from '@/types'
import { getWallProps, wallYaw } from '@/geometry/wall'
import { finishLimits, type FinishRange } from '@/geometry/wallBands'
import { pointInPolygon } from '@/geometry/polygon'
import { getCeilingProps } from '@/modules/ceiling'
import { getColumnProps } from '@/modules/structure/column'
import { setElementsProps } from '@/modules/typeLibrary'
import { useEditorStore } from '@/store/editorStore'

/*
 * Altura do revestimento: from where to where each face of a wall (or a column) is finished,
 * e.g. only up to the forro.
 */

export const hasFinishRange = (el: ElementRecord) => el.type === 'wall' || el.type === 'column'
export const rangeFaces = (el: ElementRecord) => (el.type === 'wall' ? ['a', 'b'] : ['all'])
export const pieceHeight = (el: ElementRecord) => (el.type === 'wall' ? getWallProps(el).height : getColumnProps(el).height)

export const limitsOf = (el: ElementRecord, face: string) => finishLimits(el.props.finishRange, face, pieceHeight(el))

/** Changes the heights of some faces of several pieces, as one undo step. */
export function setFinishRange(ids: string[], patchOf: (el: ElementRecord, face: string) => FinishRange | null) {
  setElementsProps(ids, (el) => {
    const ranges = { ...(el.props.finishRange as Record<string, FinishRange> | undefined) }
    for (const face of rangeFaces(el)) {
      const patch = patchOf(el, face)
      if (!patch) continue
      const next = { ...ranges[face], ...patch }
      // At the foot and at the top there is nothing to keep: it follows the piece.
      if (!next.from) delete next.from
      if (next.to == null || next.to >= pieceHeight(el) - 1e-6) delete next.to
      if (Object.keys(next).length) ranges[face] = next
      else delete ranges[face]
    }
    return { finishRange: Object.keys(ranges).length ? ranges : undefined }
  })
}

/** Points just off the face, where its room is. */
function pointsBy(el: ElementRecord, face: string): Vec2[] {
  const OFF = 0.2
  if (el.type === 'wall') {
    const { start, end, thickness } = getWallProps(el)
    const yaw = wallYaw(start, end)
    const d = (face === 'a' ? 1 : -1) * (thickness / 2 + OFF)
    return [0.5, 0.25, 0.75, 0.1, 0.9].map((t) => [
      start[0] + (end[0] - start[0]) * t + Math.cos(yaw) * d,
      start[1] + (end[1] - start[1]) * t - Math.sin(yaw) * d,
    ])
  }
  const c = getColumnProps(el)
  const r = Math.max(c.width, c.depth, c.section === 'circular' ? c.diameter : 0) / 2 + OFF
  const [x, z] = c.position
  return [[x + r, z], [x - r, z], [x, z + r], [x, z - r], [x + r, z + r], [x - r, z - r], [x + r, z - r], [x - r, z + r]]
}

/** Height of the forro that meets this face, from the foot of the piece; null without one. */
export function ceilingOver(el: ElementRecord, face: string, elements: ElementRecord[], levels: Level[]): number | null {
  const y = (e: ElementRecord) => (levels.find((l) => l.id === e.placement.levelId)?.elevation ?? 0) + (e.placement.offset ?? 0)
  const points = pointsBy(el, face)
  const foot = y(el)
  const heights = elements
    .filter((e) => e.type === 'ceiling')
    .map((e) => ({ c: getCeilingProps(e), h: y(e) + getCeilingProps(e).height - foot }))
    .filter(({ c, h }) => h > 0 && h <= pieceHeight(el) + 1e-6 && c.vertices.length > 2 && points.some((p) => pointInPolygon(p, c.vertices)))
    .map(({ h }) => Math.round(h * 1000) / 1000)
  return heights.length ? Math.max(...heights) : null
}

/** "Até o forro": every face with a forro on its side stops there. */
export function finishUpToCeiling(ids: string[], only?: string) {
  const { elements, levels, notify } = useEditorStore.getState()
  let faces = 0
  const tops = new Map<string, number>()
  for (const el of elements.filter((e) => ids.includes(e.id))) {
    for (const face of rangeFaces(el)) {
      if (only && face !== only) continue
      const h = ceilingOver(el, face, elements, levels)
      if (h == null) continue
      tops.set(`${el.id}:${face}`, h)
      faces++
    }
  }
  if (!faces) {
    notify('Não achei forro encostado aqui, mais baixo que a parede ou o pilar. Digite a altura ou desenhe o forro.')
    return
  }
  setFinishRange(ids, (el, face) => (tops.has(`${el.id}:${face}`) ? { to: tops.get(`${el.id}:${face}`)! } : null))
}
