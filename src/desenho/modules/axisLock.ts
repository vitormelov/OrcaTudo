import { create } from 'zustand'
import type { ScreenProjector, SceneSnap } from '@/engine/snap'
import type { Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { useCopyTool } from '@/modules/copy'
import { useUnderlayTool } from '@/modules/underlay/tools'

/**
 * Trava de alinhamento (like Revit): when the cursor is almost level or plumb with the
 * reference point (copy base, start of a drag, last point of a wall/beam/slab), it locks
 * exactly onto that line, so the copy never ends up a few millimeters off.
 */
const LOCK_PX = 10

interface AxisLockState {
  /** Reference point and which line the cursor is locked to */
  lock: { ref: Vec2; axis: 'x' | 'z' } | null
  set: (lock: AxisLockState['lock']) => void
}

export const useAxisLock = create<AxisLockState>((set) => ({ lock: null, set: (lock) => set({ lock }) }))

const CHAIN = new Set(['wall.draw', 'beam.draw', 'floor.draw', 'slab.draw', 'site.draw', 'measure'])

/** Where the current operation starts from, if any. */
export function axisReference(): Vec2 | null {
  const s = useEditorStore.getState()
  if (s.activeToolId === 'copy' || s.activeToolId === 'move') {
    const c = useCopyTool.getState()
    return c.phase === 'place' ? c.base : null
  }
  if (s.activeToolId === 'underlay.move') return useUnderlayTool.getState().first
  if (s.activeToolId === 'measure') return s.measurePoints.length === 1 ? s.measurePoints[0] : null
  if (CHAIN.has(s.activeToolId)) return s.draftVertices.at(-1) ?? null
  return null
}

/**
 * Locks a free cursor position onto the horizontal / vertical line through `ref` when it is
 * within a few pixels of it. Snaps to references (corners, centers…) are kept as they are.
 */
export function lockToAxis(snap: SceneSnap, ref: Vec2 | null, y: number, project: ScreenProjector): SceneSnap {
  if (!ref || (snap.kind !== 'grid' && snap.kind !== 'nearest')) {
    if (useAxisLock.getState().lock) useAxisLock.getState().set(null)
    return snap
  }
  const p = snap.point
  const sp = project([p[0], y, p[1]])
  const level: Vec2 = [p[0], ref[1]] // same Z as the reference (side by side)
  const plumb: Vec2 = [ref[0], p[1]] // same X (one above the other)
  let best: { point: Vec2; axis: 'x' | 'z'; d: number } | null = null
  if (sp) {
    for (const [point, axis] of [
      [level, 'x'],
      [plumb, 'z'],
    ] as const) {
      const q = project([point[0], y, point[1]])
      if (!q) continue
      const d = Math.hypot(q[0] - sp[0], q[1] - sp[1])
      if (d < LOCK_PX && (!best || d < best.d)) best = { point, axis, d }
    }
  }
  const cur = useAxisLock.getState().lock
  if (!best) {
    if (cur) useAxisLock.getState().set(null)
    return snap
  }
  if (!cur || cur.axis !== best.axis || cur.ref[0] !== ref[0] || cur.ref[1] !== ref[1]) {
    useAxisLock.getState().set({ ref: [ref[0], ref[1]], axis: best.axis })
  }
  return { point: best.point, kind: snap.kind }
}
