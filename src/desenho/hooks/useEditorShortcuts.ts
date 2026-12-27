import { useEffect } from 'react'
import { useEditorStore } from '@/store/editorStore'
import { groupToolId, TOOLS_BY_PACKAGE } from '@/components/layout/tools'
import { sectionBoxAroundSelection } from '@/components/viewport/SectionBox'
import { activateTool } from '@/components/layout/activateTool'
import { editorDialogOpen } from '@/components/edit/elementEditorStore'
import { cancelDrags } from '@/modules/drag'
import { rotateSelection90 } from '@/modules/structure/connections'
import { cancelCopy, confirmCopyPick, copyToClipboard, getClipboard, startCopy, startCopyPlacement, startMove, useCopyTool } from '@/modules/copy'

let lastA = 0
let lastC = 0
let lastM = 0
let lastB = 0
let lastE = 0

export function useEditorShortcuts() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // A dialog is open over the drawing: its keys are its own.
      if (editorDialogOpen()) return
      // Esc in the middle of a drag: everything goes back to where it was.
      if (e.key === 'Escape' && cancelDrags()) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        // Esc still cancels: it leaves the field and goes on below. In a list (select),
        // Delete has nothing to erase, so it deletes the selection as usual.
        const deleteFromList = target.tagName === 'SELECT' && (e.key === 'Delete')
        if (e.key !== 'Escape' && !deleteFromList) return
        target.blur()
      }

      const store = useEditorStore.getState()
      const mod = e.ctrlKey || e.metaKey
      // The budget view has no canvas tools.
      if (store.activePackage === 'orcamento') return

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        store.undo()
        return
      }
      if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault()
        store.redo()
        return
      }
      // Copies: Ctrl+D starts Copiar on the selection; Ctrl+C / Ctrl+V paste by clicking.
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        startCopy('copy')
        return
      }
      if (mod && e.key.toLowerCase() === 'c') {
        if (store.selectedIds.length && copyToClipboard(store.selectedIds)) {
          store.notify('Copiado · Ctrl+V e clique onde quer as cópias')
        }
        return
      }
      if (mod && e.key.toLowerCase() === 'v') {
        const clip = getClipboard()
        if (clip) {
          e.preventDefault()
          startCopyPlacement(clip.ids)
        }
        return
      }
      if (mod) return

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (store.selectedIds.length > 0) {
          e.preventDefault()
          store.deleteSelected()
        }
        return
      }
      // Copiar, choosing what to copy: Enter confirms, Esc gives up.
      if (useCopyTool.getState().phase === 'pick') {
        if (e.key === 'Enter') {
          e.preventDefault()
          confirmCopyPick()
          return
        }
        if (e.key === 'Escape') {
          cancelCopy()
          store.setActiveTool('select')
          store.selectOne(null)
          return
        }
      }
      if (e.key === 'Escape') {
        // One Esc stops whatever is going on: the drawing, the tool and the selection.
        if (useCopyTool.getState().phase !== null) cancelCopy()
        store.setDraftVertices([])
        store.setMeasurePoints([])
        store.setMeasureDistance(null)
        store.setActiveTool('select')
        store.selectOne(null)
        return
      }
      if (e.key === ' ' || e.code === 'Space') {
        // Space: turn the selection 90° (with what is connected to it).
        if (store.selectedIds.length > 0) {
          e.preventDefault()
          if (rotateSelection90(store.selectedIds)) store.notify('Girado 90°')
        }
        return
      }
      // CO (like Revit): Copiar
      if (e.key.toLowerCase() === 'c') {
        lastC = performance.now()
        return
      }
      if (e.key.toLowerCase() === 'o' && performance.now() - lastC < 600) {
        lastC = 0
        startCopy('copy')
        return
      }
      // BX (like Revit): caixa de corte em volta da seleção
      if (e.key.toLowerCase() === 'b') {
        lastB = performance.now()
        return
      }
      if (e.key.toLowerCase() === 'x' && performance.now() - lastB < 600) {
        lastB = 0
        sectionBoxAroundSelection()
        return
      }
      // MV (like Revit): Mover
      if (e.key.toLowerCase() === 'm') {
        lastM = performance.now()
        return
      }
      if (e.key.toLowerCase() === 'v' && performance.now() - lastM < 600) {
        lastM = 0
        startMove()
        return
      }
      // ME: Medir
      if (e.key.toLowerCase() === 'e' && performance.now() - lastM < 600) {
        lastM = 0
        store.setActiveTool('measure')
        return
      }
      // ED: Editar
      if (e.key.toLowerCase() === 'e') {
        lastE = performance.now()
        return
      }
      if (e.key.toLowerCase() === 'd' && performance.now() - lastE < 600) {
        lastE = 0
        activateTool('edit')
        return
      }
      // AA (like Revit's AL): Alinhar
      if (e.key.toLowerCase() === 'a') {
        const now = performance.now()
        if (now - lastA < 600) {
          lastA = 0
          store.setActiveTool('align')
          store.notify('Alinhar: clique na face de referência, depois na face que deve encostar nela')
        } else lastA = now
        return
      }
      if (e.key.toLowerCase() === 'f') {
        store.requestCamera('fit')
        return
      }
      const tools = TOOLS_BY_PACKAGE[store.activePackage]
      const index = Number(e.key) - 1
      if (Number.isInteger(index) && tools[index]) {
        const t = tools[index]
        store.setActiveTool(t.children ? groupToolId(t) : t.id)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
