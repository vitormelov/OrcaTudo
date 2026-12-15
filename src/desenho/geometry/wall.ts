import type { ElementRecord, Vec2, Vec3 } from '@/types'
import { distance2 } from '@/geometry/polygon'

export interface WallProps {
  height: number
  thickness: number
  material: string
  color: string
  finish: string
  start: Vec2
  end: Vec2
}

export function getWallProps(el: ElementRecord): WallProps {
  const p = el.props
  return {
    height: Number(p.height ?? 2.8),
    thickness: Number(p.thickness ?? 0.15),
    material: String(p.material ?? 'bloco_ceramico'),
    color: String(p.color ?? '#d6d3d1'),
    finish: String(p.finish ?? 'reboco'),
    start: (p.start as Vec2) ?? [0, 0],
    end: (p.end as Vec2) ?? [1, 0],
  }
}

export function wallLength(start: Vec2, end: Vec2): number {
  return distance2(start, end)
}

export function wallDirection(start: Vec2, end: Vec2): Vec2 {
  const len = wallLength(start, end) || 1
  return [(end[0] - start[0]) / len, (end[1] - start[1]) / len]
}

export function wallNormal(start: Vec2, end: Vec2): Vec2 {
  const [dx, dz] = wallDirection(start, end)
  return [-dz, dx]
}

export function wallCenter(start: Vec2, end: Vec2): Vec3 {
  return [(start[0] + end[0]) / 2, 0, (start[1] + end[1]) / 2]
}

export function wallYaw(start: Vec2, end: Vec2): number {
  return Math.atan2(end[0] - start[0], end[1] - start[1])
}

/** Project a world XZ point onto wall segment; returns t in [0,1] and distance */
export function projectOntoWall(
  point: Vec2,
  start: Vec2,
  end: Vec2,
): { t: number; dist: number; point: Vec2 } {
  const dx = end[0] - start[0]
  const dz = end[1] - start[1]
  const len2 = dx * dx + dz * dz || 1
  let t = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dz) / len2
  t = Math.max(0, Math.min(1, t))
  const onWall: Vec2 = [start[0] + t * dx, start[1] + t * dz]
  const dist = distance2(point, onWall)
  return { t, dist, point: onWall }
}

/** Axis-aligned box in the wall's local frame: z along the wall (start → end), y up from the base. */
export interface WallBox {
  z0: number
  z1: number
  y0: number
  y1: number
}

const JOIN_EPS = 0.02

/** Vertical/horizontal span of every door/window hosted by this wall, in wall-local coordinates. */
export function wallOpeningSpans(wall: ElementRecord, elements: ElementRecord[]): WallBox[] {
  const w = getWallProps(wall)
  const length = wallLength(w.start, w.end)
  const spans: WallBox[] = []
  for (const el of elements) {
    if (el.relations.hostId !== wall.id) continue
    const width = Number(el.props.width ?? 0.8)
    const height = Number(el.props.height ?? 2.1)
    const sill = el.type === 'window' ? Number(el.props.sill ?? 1) : 0
    const center = (Number(el.props.offset ?? 0.5) - 0.5) * length
    spans.push({
      z0: Math.max(-length / 2, center - width / 2),
      z1: Math.min(length / 2, center + width / 2),
      y0: Math.max(0, sill),
      y1: Math.min(w.height, sill + height),
    })
  }
  return spans.sort((a, b) => a.z0 - b.z0)
}

/**
 * How far to extend each wall end so L/T corners close without a notch.
 * Only ends that touch another wall on the same level are extended.
 */
export function wallEndExtensions(wall: ElementRecord, elements: ElementRecord[]): [number, number] {
  const w = getWallProps(wall)
  const half = w.thickness / 2
  const touches = (p: Vec2) =>
    elements.some((other) => {
      if (other.id === wall.id || other.type !== 'wall') return false
      if (other.placement.levelId !== wall.placement.levelId) return false
      const o = getWallProps(other)
      return projectOntoWall(p, o.start, o.end).dist < JOIN_EPS
    })
  return [touches(w.start) ? half : 0, touches(w.end) ? half : 0]
}

/** Split a wall into solid boxes around its openings. */
export function buildWallBoxes(
  length: number,
  height: number,
  openings: WallBox[],
  extStart = 0,
  extEnd = 0,
): WallBox[] {
  const boxes: WallBox[] = []
  let cursor = -length / 2 - extStart
  for (const op of openings) {
    const z0 = Math.max(op.z0, cursor)
    if (op.z1 <= z0) continue
    if (z0 > cursor) boxes.push({ z0: cursor, z1: z0, y0: 0, y1: height })
    if (op.y0 > 0) boxes.push({ z0, z1: op.z1, y0: 0, y1: op.y0 })
    if (op.y1 < height) boxes.push({ z0, z1: op.z1, y0: op.y1, y1: height })
    cursor = op.z1
  }
  const end = length / 2 + extEnd
  if (end > cursor) boxes.push({ z0: cursor, z1: end, y0: 0, y1: height })
  return boxes.filter((b) => b.z1 - b.z0 > 1e-4 && b.y1 - b.y0 > 1e-4)
}

/** True when segment a→b lies on top of an existing wall (both ends on it). */
export function segmentCoveredByWall(a: Vec2, b: Vec2, walls: ElementRecord[]): boolean {
  return walls.some((wall) => {
    const w = getWallProps(wall)
    return (
      projectOntoWall(a, w.start, w.end).dist < JOIN_EPS &&
      projectOntoWall(b, w.start, w.end).dist < JOIN_EPS
    )
  })
}

/** Room for an opening along a wall, in meters from the wall start along its axis. */
export interface OpeningRange {
  length: number
  /** Inner face of the wall joined at the start (0 if that end is free) */
  startFace: number
  /** Inner face of the wall joined at the end (length if that end is free) */
  endFace: number
}

export function openingRange(wall: ElementRecord, elements: ElementRecord[]): OpeningRange {
  const w = getWallProps(wall)
  const length = wallLength(w.start, w.end)
  const [extStart, extEnd] = wallEndExtensions(wall, elements)
  return { length, startFace: extStart, endFace: length - extEnd }
}

/** Clear distances from an opening's edges to the start and end corners. */
export function openingGaps(center: number, width: number, range: OpeningRange): [number, number] {
  return [center - width / 2 - range.startFace, range.endFace - (center + width / 2)]
}
