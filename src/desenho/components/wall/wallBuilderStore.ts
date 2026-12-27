import { create } from 'zustand'
import { useEditorStore } from '@/store/editorStore'

/** What the builder is working on: a new saved wall, one already saved, or a drawn wall. */
export type BuilderTarget = { kind: 'new' } | { kind: 'type'; id: string } | { kind: 'wall'; id: string }

export const useWallBuilder = create<{
  target: BuilderTarget | null
  open: (target: BuilderTarget) => void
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
