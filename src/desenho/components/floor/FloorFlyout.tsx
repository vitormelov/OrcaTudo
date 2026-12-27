import { useFloorTypes } from '@/modules/floor/floorTypes'
import { useEditorStore } from '@/store/editorStore'
import { SavedTypesFlyout } from '@/components/builder/SavedTypesFlyout'
import { useFloorBuilder } from '@/components/floor/floorBuilderStore'
import { FloorSwatch, layersSummary, thicknessText } from '@/components/floor/floorText'

/** Menu of the Piso button. */
export function FloorFlyout(place: { top: number; left: number; onClose: () => void }) {
  const { types, activeId, setActive, duplicate, remove } = useFloorTypes()
  const open = useFloorBuilder((s) => s.open)
  return (
    <SavedTypesFlyout
      {...place}
      label="Pisos"
      common="Piso comum"
      newLabel="Montar novo piso"
      removeHint="Os pisos já desenhados continuam como estão"
      types={types}
      activeId={activeId}
      swatch={(t) => <FloorSwatch layers={t.layers} color={t.color} />}
      describe={(t) => `${layersSummary(t.layers)}. ${thicknessText(t.layers)}.`}
      onPick={(id) => {
        setActive(id)
        useEditorStore.getState().setActiveTool('floor.draw')
      }}
      onNew={() => open({ kind: 'new' })}
      onEdit={(id) => open({ kind: 'type', id })}
      onDuplicate={duplicate}
      onRemove={remove}
    />
  )
}
