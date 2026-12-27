import { create } from 'zustand'
import { useEditorStore } from '@/store/editorStore'

/** What the builder is working on: a new saved floor, one already saved, or a drawn one. */
export type FloorTarget = { kind: 'new' } | { kind: 'type'; id: string } | { kind: 'floor'; id: string }

export const useFloorBuilder = create<{
  target: FloorTarget | null
  open: (target: FloorTarget) => void
  close: () => void
}>((set) => ({
  target: null,
  open: (target) => {
    // Nothing half drawn behind the builder.
    useEditorStore.getState().setDraftVertices([])
    set({ target })
  },
  close: () => set({ target: null }),
}))
