import { create } from 'zustand'
import type { ToolDefinition } from '@/engine/types'
import type { Underlay, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { scaleLabel, snapUsual } from '@/utils/pdf/scale'

/**
 * Tools for the bases (PDF/imagens):
 *  - Calibrar escala: two clicks on a known dimension of the drawing, then type its real length.
 *  - Mover base: click a point of the drawing, then where it must go (snaps to the model).
 */

interface Calibration {
  first: Vec2
  measured: number
}

interface UnderlayToolState {
  first: Vec2 | null
  setFirst: (p: Vec2 | null) => void
  /** Where the base being dragged will land */
  dragged: Vec2 | null
  setDragged: (p: Vec2 | null) => void
  /** Two points picked, waiting for the real length */
  calibration: Calibration | null
  setCalibration: (c: Calibration | null) => void
}

export const useUnderlayTool = create<UnderlayToolState>((set) => ({
  first: null,
  setFirst: (first) => set({ first }),
  dragged: null,
  setDragged: (dragged) => set({ dragged }),
  calibration: null,
  setCalibration: (calibration) => set({ calibration }),
}))

useEditorStore.subscribe((s, prev) => {
  if (s.activeToolId !== prev.activeToolId) useUnderlayTool.getState().setFirst(null)
})

/** The base of the active level under a point of the plan (the last one is on top). */
export function underlayAt(p: Vec2): Underlay | null {
  const s = useEditorStore.getState()
  for (const u of [...s.underlays].reverse()) {
    if (!u.visible || u.levelId !== s.activeLevelId) continue
    const rot = (u.rotation * Math.PI) / 180
    const x = p[0] - u.position[0]
    const z = p[1] - u.position[1]
    const across = Math.abs(x * Math.cos(rot) - z * Math.sin(rot))
    const down = Math.abs(x * Math.sin(rot) + z * Math.cos(rot))
    if (across <= (u.pixelWidth * u.metersPerPixel) / 2 && down <= (u.pixelHeight * u.metersPerPixel) / 2) return u
  }
  return null
}

export function setUnderlayLocked(id: string, locked: boolean) {
  const s = useEditorStore.getState()
  if (locked && s.activeToolId.startsWith('underlay.')) {
    s.setActiveTool('select')
    s.selectUnderlay(id)
  }
  s.updateUnderlay(id, { locked })
  s.notify(locked ? 'PDF travado: não sai mais do lugar' : 'PDF destravado: arraste para mover')
}

function target() {
  const s = useEditorStore.getState()
  return s.underlays.find((u) => u.id === s.selectedUnderlayId) ?? null
}

export function startUnderlayTool(id: 'underlay.calibrate' | 'underlay.move') {
  const s = useEditorStore.getState()
  const u = target()
  if (!u || u.locked) return
  if (u.levelId !== s.activeLevelId) s.setActiveLevelId(u.levelId)
  s.setActiveTool(id)
  // Precise clicks need the plan view.
  if (s.viewMode !== 'planta') s.requestCamera('top')
  const sel = useEditorStore.getState()
  sel.selectUnderlay(u.id)
}

/** Mover: the PDF was clicked at this point, so it is already taken by it. */
export function grabUnderlay(id: string, point: Vec2) {
  const s = useEditorStore.getState()
  s.setActiveTool('underlay.move')
  s.selectUnderlay(id)
  useUnderlayTool.getState().setFirst(point)
}

export const calibrateTool: ToolDefinition = {
  id: 'underlay.calibrate',
  label: 'Calibrar escala',
  icon: 'measure',
  onPointerDown: (event) => {
    const s = useEditorStore.getState()
    const u = target()
    if (!u) return s.setActiveTool('select')
    // On the PDF's own corners and lines: a click "more or less there" would spoil the scale.
    const p = event.snapped
    const st = useUnderlayTool.getState()
    if (!st.first) return st.setFirst(p)
    const first = st.first
    const measured = Math.hypot(p[0] - first[0], p[1] - first[1])
    st.setFirst(null)
    if (measured < 1e-3) return
    st.setCalibration({ first, measured })
  },
}

/** Applies the real length typed for the two picked points: the base becomes 1:1. */
export function applyCalibration(realMeters: number) {
  const s = useEditorStore.getState()
  const st = useUnderlayTool.getState()
  const c = st.calibration
  const u = target()
  st.setCalibration(null)
  if (!c || !u || !(realMeters > 0)) return
  let metersPerPixel = u.metersPerPixel * (realMeters / c.measured)
  // A dimension is written to the centimeter: when the result is a usual scale within that
  // rounding (1:125,2 from "3,53"), the sheet is exactly 1:125.
  if (u.inPoints) metersPerPixel = snapUsual(metersPerPixel, Math.min(0.004, 0.0005 + 0.006 / realMeters))
  const k = metersPerPixel / u.metersPerPixel
  // Scale about the first point, so it stays where it is.
  s.updateUnderlay(u.id, {
    metersPerPixel,
    position: [c.first[0] + (u.position[0] - c.first[0]) * k, c.first[1] + (u.position[1] - c.first[1]) * k],
  })
  s.setActiveTool('select')
  s.selectUnderlay(u.id)
  const cm = Math.round(realMeters * 1000) / 10
  s.notify(`Escala acertada${u.inPoints ? ` (${scaleLabel(metersPerPixel)})` : ''}: essa medida agora tem ${String(cm).replace('.', ',')} cm no projeto`)
}

export const moveUnderlayTool: ToolDefinition = {
  id: 'underlay.move',
  label: 'Mover base',
  icon: 'select',
  onPointerDown: (event) => {
    const s = useEditorStore.getState()
    const u = target()
    if (!u) return s.setActiveTool('select')
    const st = useUnderlayTool.getState()
    if (!st.first) return st.setFirst(event.snapped)
    const to = event.snapped
    const dx = to[0] - st.first[0]
    const dz = to[1] - st.first[1]
    st.setFirst(null)
    s.updateUnderlay(u.id, { position: [u.position[0] + dx, u.position[1] + dz] })
    s.commitUnderlayMove(u.id, u.position)
    s.setActiveTool('select')
    s.selectUnderlay(u.id)
    s.notify('PDF movido · use Travar para ele não sair do lugar')
  },
}
