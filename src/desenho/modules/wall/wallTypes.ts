import type { ElementRecord } from '@/types'
import type { WallBand } from '@/geometry/wallBands'
import { useEditorStore } from '@/store/editorStore'
import { createTypeLibrary, setElementsProps } from '@/modules/typeLibrary'

/*
 * Paredes salvas: what a wall is made of (block, thickness, bands of finish of each face),
 * put together in the builder.
 */

export interface WallType {
  id: string
  name: string
  material: string
  thickness: number
  height: number
  bands: { a: WallBand[]; b: WallBand[] }
}

export const useWallTypes = createTypeLibrary<WallType>('orcaobra.paredes', (t) => !!t.bands?.a?.length && !!t.bands?.b?.length)

export function wallTypeProps(t: WallType): Record<string, unknown> {
  return {
    material: t.material,
    thickness: t.thickness,
    height: t.height,
    faceBands: structuredClone(t.bands),
    faceFinishes: undefined,
    wallTypeId: t.id,
  }
}

/** The saved wall on a drawn one: its height stays, and so does the side it was turned to. */
export function wallTypePropsFor(el: ElementRecord, t: WallType): Record<string, unknown> {
  const { a, b } = structuredClone(t.bands)
  return { ...wallTypeProps(t), height: el.props.height, faceBands: el.props.wallFlipped ? { a: b, b: a } : { a, b } }
}

/** Face A's finishes go to face B and the other way round. */
export function flipWall(id: string) {
  setElementsProps([id], (el) => {
    const swap = (v: unknown) => {
      if (!v || typeof v !== 'object') return undefined
      const { a, b } = v as { a?: unknown; b?: unknown }
      return { ...(b !== undefined && { a: b }), ...(a !== undefined && { b: a }) }
    }
    // What is already there goes along with its finish.
    const existing = Array.isArray(el.props.existing)
      ? el.props.existing.map((p) => String(p).replace(/^[ab]:/, (f) => (f === 'a:' ? 'b:' : 'a:')))
      : undefined
    return { existing, finishRange: swap(el.props.finishRange), faceBands: swap(el.props.faceBands), faceFinishes: swap(el.props.faceFinishes), wallFlipped: !el.props.wallFlipped }
  })
}

export function activeWallTypeProps(): Record<string, unknown> | null {
  const { types, activeId } = useWallTypes.getState()
  const t = types.find((x) => x.id === activeId)
  return t ? wallTypeProps(t) : null
}

/** Walls of this drawing still equal to the saved one (not edited by hand since). */
export const wallsOfType = (elements: ElementRecord[], typeId: string) =>
  elements.filter((e) => e.type === 'wall' && e.props.wallTypeId === typeId)

/** Takes the saved wall's new version to the walls drawn with it; a height set by hand stays. */
export function updateWallsOfType(type: WallType, previousHeight: number) {
  const ids = wallsOfType(useEditorStore.getState().elements, type.id).map((e) => e.id)
  setElementsProps(ids, (el) => ({
    ...wallTypePropsFor(el, type),
    ...(Number(el.props.height) === previousHeight && { height: type.height }),
  }))
  return ids.length
}
