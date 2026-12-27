import { useWallTypes } from '@/modules/wall/wallTypes'
import { useEditorStore } from '@/store/editorStore'
import { SavedTypesFlyout } from '@/components/builder/SavedTypesFlyout'
import { useWallBuilder } from '@/components/wall/wallBuilderStore'
import { WallSwatch } from '@/components/wall/WallSwatch'
import { centimetres, faceSummary, materialLabel } from '@/components/wall/wallText'

/** Menu of the Parede button. */
export function WallFlyout(place: { top: number; left: number; onClose: () => void }) {
  const { types, activeId, setActive, duplicate, remove } = useWallTypes()
  const open = useWallBuilder((s) => s.open)
  return (
    <SavedTypesFlyout
      {...place}
      label="Paredes"
      common="Parede comum"
      newLabel="Montar nova parede"
      removeHint="As paredes já desenhadas continuam como estão"
      types={types}
      activeId={activeId}
      swatch={(t) => <WallSwatch bands={t.bands.a} height={t.height} material={t.material} />}
      describe={(t) => `${materialLabel(t.material)}, ${centimetres(t.thickness)}. A: ${faceSummary(t.bands.a)}. B: ${faceSummary(t.bands.b)}.`}
      onPick={(id) => {
        setActive(id)
        useEditorStore.getState().setActiveTool('wall.draw')
      }}
      onNew={() => open({ kind: 'new' })}
      onEdit={(id) => open({ kind: 'type', id })}
      onDuplicate={duplicate}
      onRemove={remove}
    />
  )
}
