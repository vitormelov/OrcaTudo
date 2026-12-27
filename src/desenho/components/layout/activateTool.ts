import { openEditor } from '@/components/edit/elementEditorStore'
import { useEditorStore } from '@/store/editorStore'

/** Picks a tool the way the toolbar does (shared by the toolbar and the tool wheel). */
export function activateTool(id: string) {
  const store = useEditorStore.getState()
  // Apagar with something selected: deletes all of it right away.
  if (id === 'delete' && store.selectedIds.length > 0) {
    const n = store.selectedIds.length
    store.deleteSelected()
    store.notify(n === 1 ? '1 elemento apagado · Ctrl+Z desfaz' : `${n} elementos apagados · Ctrl+Z desfaz`)
    return
  }
  // Editar with one thing selected: opens it. Otherwise the next click says which one.
  if (id === 'edit' && store.selectedIds.length === 1) {
    openEditor(store.selectedIds[0])
    return
  }
  store.setActiveTool(id)
}
