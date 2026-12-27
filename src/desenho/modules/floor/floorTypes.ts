import type { ElementRecord } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { createTypeLibrary, setElementsProps } from '@/modules/typeLibrary'
import { normalizeLayers } from '@/modules/floor/layers'

/* Pisos salvos: the layers of a floor and its skirting, put together in the builder. */

export interface FloorType {
  id: string
  name: string
  /** Bottom to top (ids of FLOOR_LAYERS) */
  layers: string[]
  /** Color of the finish */
  color: string
  /** Skirting (id of SKIRTINGS); null = none */
  skirting: string | null
}

export const useFloorTypes = createTypeLibrary<FloorType>('orcaobra.pisos', (t) => normalizeLayers(t.layers).length > 0)

export const floorTypeProps = (t: FloorType): Record<string, unknown> => ({
  layers: [...t.layers],
  color: t.color,
  skirting: t.skirting,
  floorTypeId: t.id,
})

export function activeFloorTypeProps(): Record<string, unknown> | null {
  const { types, activeId } = useFloorTypes.getState()
  const t = types.find((x) => x.id === activeId)
  return t ? floorTypeProps(t) : null
}

/** Floors of this drawing still equal to the saved one (not edited by hand since). */
export const floorsOfType = (elements: ElementRecord[], typeId: string) =>
  elements.filter((e) => e.type === 'floor' && e.props.floorTypeId === typeId)

/** Takes the saved floor's new version to the ones drawn with it; the sides marked stay. */
export function updateFloorsOfType(type: FloorType) {
  const ids = floorsOfType(useEditorStore.getState().elements, type.id).map((e) => e.id)
  setElementsProps(ids, () => floorTypeProps(type))
  return ids.length
}
