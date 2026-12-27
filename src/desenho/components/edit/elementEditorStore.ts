import { create } from 'zustand'
import { registry } from '@/engine/registry'
import type { ElementRecord } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { useFloorBuilder } from '@/components/floor/floorBuilderStore'
import { useWallBuilder } from '@/components/wall/wallBuilderStore'

/** The drawn element open in the edit dialog. */
export const useElementEditor = create<{ id: string | null; close: () => void }>((set) => ({
  id: null,
  close: () => set({ id: null }),
}))

/** Paredes and pisos have their own builder; the others need something to choose. */
export function canEdit(el: ElementRecord): boolean {
  return el.type === 'wall' || el.type === 'floor' || (registry.get(el.type)?.propertiesSchema.length ?? 0) > 0
}

/** Editar: opens the right dialog for an element (roda, toolbar, ED and the panel). */
export function openEditor(id: string) {
  const store = useEditorStore.getState()
  const el = store.elements.find((e) => e.id === id)
  if (!el) return
  store.setActiveTool('select')
  store.selectOne(id)
  if (!canEdit(el)) {
    store.notify(`${el.name}: não há opções para editar`)
    return
  }
  if (el.type === 'wall') useWallBuilder.getState().open({ kind: 'wall', id })
  else if (el.type === 'floor') useFloorBuilder.getState().open({ kind: 'floor', id })
  else useElementEditor.setState({ id })
}

/** A dialog is over the drawing: the drawing's keys must not act. */
export const editorDialogOpen = () =>
  !!(useWallBuilder.getState().target || useFloorBuilder.getState().target || useElementEditor.getState().id)
