import type { ThreeEvent } from '@react-three/fiber'
import { Edges } from '@react-three/drei'
import type { ElementRenderProps } from '@/engine/types'

export const SELECTION_COLOR = '#2563eb'

/**
 * Selection highlight: blue lines on the mesh's real edges (place it inside the <mesh>).
 * Replaces drei's <Outlines>, whose inflated hull broke apart on custom geometry and
 * showed up as blue triangles over the faces.
 */
export function SelectionEdges() {
  return <Edges color={SELECTION_COLOR} lineWidth={2} threshold={20} renderOrder={2} />
}

let dragEndedAt = 0

/** Call when a drag finishes, so the click fired on release isn't treated as "click on empty space". */
export function markDragEnd() {
  dragEndedAt = performance.now()
}

export function justDragged() {
  return performance.now() - dragEndedAt < 250
}

/**
 * Material props for elements drawn as translucent context (levels above the active one).
 * Pair with `key={materialKey(ghost)}`: three.js won't rebuild a material whose
 * `transparent` flag flips at runtime, so the material must remount instead.
 */
export function materialKey(ghost: boolean | undefined) {
  return ghost ? 'ghost' : 'solid'
}

/** Faces are pushed slightly back in depth so selection edges never z-fight with them. */
const DEPTH_OFFSET = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }

export function ghostMaterial(ghost: boolean | undefined, opacity = 1) {
  if (ghost) return { ...DEPTH_OFFSET, transparent: true, opacity: 0.12, depthWrite: false }
  return opacity < 1 ? { ...DEPTH_OFFSET, transparent: true, opacity } : DEPTH_OFFSET
}

/** Click handler that selects the element; ghosts let the click pass through to what is behind. */
export function elementClick(
  id: string,
  onSelect: ElementRenderProps['onSelect'],
  ghost?: boolean,
) {
  return (e: ThreeEvent<MouseEvent>) => {
    if (ghost) return
    e.stopPropagation()
    onSelect(id, [e.point.x, e.point.y, e.point.z], e.nativeEvent)
  }
}
