import type { ToolPointerEvent } from '@/engine/types'
import { distance2, isSelfIntersecting, pointsEqual } from '@/geometry/polygon'
import { useEditorStore } from '@/store/editorStore'
import { acceptDrawClick } from '@/utils/drawGuard'
import type { ElementRecord, Vec2 } from '@/types'

/**
 * Polygon drawing (piso, laje): each click adds a vertex; clicking the first vertex
 * closes the outline and hands it to `onClose`.
 */
export function polygonClick(event: ToolPointerEvent, what: string, onClose: (vertices: Vec2[]) => void) {
  if (!acceptDrawClick(event.snapped, 200)) return
  const store = useEditorStore.getState()
  const pt = event.snapped
  const verts = [...store.draftVertices]

  if (verts.length >= 3 && pointsEqual(pt, verts[0], 0.3)) {
    if (isSelfIntersecting(verts)) {
      store.notify(`Polígono inválido: as bordas ${what} se cruzam`)
      return
    }
    onClose(verts)
    store.setDraftVertices([])
    return
  }

  if (verts.length > 0 && pointsEqual(pt, verts[verts.length - 1], 0.15)) return
  store.setDraftVertices([...verts, pt])
}

/**
 * Chained segments (parede, viga): each click ends one segment and starts the next;
 * clicking the chain's first point closes the loop. Esc finishes.
 */
export function chainClick(event: ToolPointerEvent, onSegment: (start: Vec2, end: Vec2) => void) {
  if (!acceptDrawClick(event.snapped, 150)) return
  const store = useEditorStore.getState()
  const pt = event.snapped
  const chain = store.draftVertices

  if (chain.length === 0) {
    store.setDraftVertices([pt])
    return
  }
  const start = chain[chain.length - 1]
  if (distance2(start, pt) < 0.25) return

  onSegment(start, pt)

  if (chain.length >= 2 && pointsEqual(pt, chain[0], 0.05)) {
    store.setDraftVertices([])
    return
  }
  store.setDraftVertices([...chain, pt])
}

/** Next sequential number for a new element of this type. */
export function nextIndex(type: string): number {
  // After the highest number in use, so deleting one never leads to a repeated name.
  const same = useEditorStore.getState().elements.filter((e: ElementRecord) => e.type === type)
  const used = same.map((e) => Number(/(\d+)\s*$/.exec(e.name)?.[1] ?? 0))
  return Math.max(same.length, ...used) + 1
}
