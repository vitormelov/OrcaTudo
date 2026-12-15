import { create } from 'zustand'
import { registry } from '@/engine/registry'
import type { ToolDefinition } from '@/engine/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { columnFootprint } from '@/modules/structure/common'
import { footingFootprint } from '@/modules/structure/footing'
import { applyMove, isMovable, planMove } from '@/modules/structure/connections'

/**
 * Alinhar (like Revit's AL): first click picks a reference line (a face of a column, wall,
 * beam, footing or slab edge); second click picks a parallel face of another element, which
 * slides perpendicular until both lines coincide. What is connected follows.
 */

export interface Edge {
  a: Vec2
  b: Vec2
  elementId: string
}

interface AlignState {
  reference: Edge | null
  hover: Edge | null
  setReference: (e: Edge | null) => void
  setHover: (e: Edge | null) => void
}

export const useAlignStore = create<AlignState>((set) => ({
  reference: null,
  hover: null,
  setReference: (reference) => set({ reference }),
  setHover: (hover) => set({ hover }),
}))

// Leaving the tool forgets the reference.
useEditorStore.subscribe((s, prev) => {
  if (s.activeToolId !== prev.activeToolId) useAlignStore.setState({ reference: null, hover: null })
})

const v2 = (p: unknown): Vec2 => (Array.isArray(p) ? (p as Vec2) : [0, 0])

function polygonEdges(poly: Vec2[], elementId: string): Edge[] {
  return poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length], elementId }))
}

/** Side lines of a bar (beam, wall) of the given width along a → b. */
function barEdges(a: Vec2, b: Vec2, width: number, elementId: string): Edge[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (len < 1e-6) return []
  const nx = (-(b[1] - a[1]) / len) * (width / 2)
  const nz = ((b[0] - a[0]) / len) * (width / 2)
  const p1: Vec2 = [a[0] + nx, a[1] + nz]
  const p2: Vec2 = [b[0] + nx, b[1] + nz]
  const p3: Vec2 = [b[0] - nx, b[1] - nz]
  const p4: Vec2 = [a[0] - nx, a[1] - nz]
  return polygonEdges([p1, p2, p3, p4], elementId)
}

/** Plan-view faces of an element (empty when it has none to align). */
export function edgesOf(el: ElementRecord): Edge[] {
  const p = el.props
  switch (el.type) {
    case 'column': {
      const [w, d] = columnFootprint(el)
      const [x, z] = v2(p.position)
      return polygonEdges(
        [
          [x - w / 2, z - d / 2],
          [x + w / 2, z - d / 2],
          [x + w / 2, z + d / 2],
          [x - w / 2, z + d / 2],
        ],
        el.id,
      )
    }
    case 'beam':
      return barEdges(v2(p.start), v2(p.end), Number(p.width ?? 0.15), el.id)
    case 'wall':
      return barEdges(v2(p.start), v2(p.end), Number(p.thickness ?? 0.15), el.id)
    case 'footing': {
      const [x, z] = v2(p.position)
      return polygonEdges(
        footingFootprint(el).map(([px, pz]) => [x + px, z + pz] as Vec2),
        el.id,
      )
    }
    case 'slab':
    case 'floor':
    case 'ceiling':
    case 'site':
      return polygonEdges((p.vertices as Vec2[]) ?? [], el.id)
    default: {
      // Anything else with an outline (canteiro, estacionamento, vagas, escavação…):
      // its corners and sides snap too.
      const v = registry.get(el.type)?.geometry?.(el)?.vertices
      return v && v.length >= 3 ? polygonEdges(v, el.id) : []
    }
  }
}

/** Screen projection of the viewport, kept up to date by the align overlay. */
type Projector = (world: [number, number, number]) => [number, number] | null
let view: { project: Projector; rect: DOMRect } | null = null
export function setAlignView(v: { project: Projector; rect: DOMRect }) {
  view = v
}

function pxToSegment(p: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  const t = len2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])
}

/** Pixel distance from the cursor to the face, drawn at the base and the top of the story. */
function screenDistance(cursor: [number, number], e: Edge, heights: number[]) {
  if (!view) return Infinity
  let best = Infinity
  for (const h of heights) {
    const a = view.project([e.a[0], h, e.a[1]])
    const b = view.project([e.b[0], h, e.b[1]])
    if (a && b) best = Math.min(best, pxToSegment(cursor, a, b))
  }
  return best
}

function storyHeights() {
  const s = useEditorStore.getState()
  const level = s.levels.find((l) => l.id === s.activeLevelId) ?? s.levels[0]
  const base = level?.elevation ?? 0
  return [base, base + (level?.height ?? 3)]
}

function direction(e: Edge): Vec2 {
  const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) || 1
  return [(e.b[0] - e.a[0]) / len, (e.b[1] - e.a[1]) / len]
}

const parallel = (e: Edge, f: Edge) => {
  const [a, b] = [direction(e), direction(f)]
  return Math.abs(a[0] * b[1] - a[1] * b[0]) < 0.035 // ~2°
}

const PICK_PX = 12

function candidates(filter: (el: ElementRecord) => boolean): Edge[] {
  const s = useEditorStore.getState()
  return s.elements.filter((e) => e.placement.levelId === s.activeLevelId && filter(e)).flatMap(edgesOf)
}

/** Face nearest to the cursor on screen; columns and walls win ties over beams running through them. */
export function pickEdge(cursor: [number, number], edges: Edge[]): Edge | null {
  const s = useEditorStore.getState()
  const heights = storyHeights()
  let best: Edge | null = null
  let bestD = PICK_PX
  for (const e of edges) {
    const type = s.elements.find((x) => x.id === e.elementId)?.type
    const d = screenDistance(cursor, e, heights) + (type === 'beam' ? 3 : 0)
    if (d < bestD) {
      bestD = d
      best = e
    }
  }
  return best
}

const editable = (el: ElementRecord) => {
  const s = useEditorStore.getState()
  const pkg = registry.get(el.type)?.package
  return isMovable(el) && (s.activePackage === 'orcamento' || s.activePackage === 'completo' || pkg === s.activePackage)
}

/** Second step: faces of other movable elements parallel to the reference. */
function targetEdges(ref: Edge) {
  return candidates((el) => el.id !== ref.elementId && editable(el)).filter((e) => parallel(e, ref))
}

export function hoverAt(point: [number, number]) {
  const ref = useAlignStore.getState().reference
  const edge = ref ? pickEdge(point, targetEdges(ref)) : pickEdge(point, candidates(() => true))
  const cur = useAlignStore.getState().hover
  if (edge?.a !== cur?.a || edge?.b !== cur?.b) useAlignStore.getState().setHover(edge)
}

function align(ref: Edge, target: Edge) {
  const store = useEditorStore.getState()
  // Perpendicular distance from the target line to the reference line.
  const [dx, dz] = direction(ref)
  const n: Vec2 = [-dz, dx]
  const gap = (ref.a[0] - target.a[0]) * n[0] + (ref.a[1] - target.a[1]) * n[1]
  if (Math.abs(gap) < 1e-4) {
    store.notify('Já está alinhado')
    return
  }
  const before = store.elements
  const plan = planMove([target.elementId], before)
  const mm = (v: number) => Math.round(v * 1000) / 1000
  store.setElements(applyMove(plan, before, mm(n[0] * gap), mm(n[1] * gap)))
  const el = before.find((e) => e.id === target.elementId)
  const refEl = before.find((e) => e.id === ref.elementId)
  store.notify(`${el?.name ?? 'Elemento'} alinhado à face de ${refEl?.name ?? 'referência'} (${Math.round(Math.abs(gap) * 100)} cm)`)
}

export const alignTool: ToolDefinition = {
  id: 'align',
  label: 'Alinhar',
  icon: 'align',
  onPointerDown: (event) => {
    const native = event.nativeEvent as PointerEvent | MouseEvent | undefined
    if (!view || !native) return
    const point: [number, number] = [native.clientX - view.rect.left, native.clientY - view.rect.top]
    const st = useAlignStore.getState()
    const store = useEditorStore.getState()
    if (!st.reference) {
      const ref = pickEdge(point, candidates(() => true))
      if (!ref) {
        store.notify('Clique perto de uma face (borda) para usar como referência')
        return
      }
      st.setReference(ref)
      st.setHover(null)
      return
    }
    const target = pickEdge(point, targetEdges(st.reference))
    if (!target) {
      store.notify('Clique na face paralela do elemento que deve se alinhar')
      return
    }
    align(st.reference, target)
    // Ready for the next alignment (new reference).
    st.setReference(null)
    st.setHover(null)
  },
}
