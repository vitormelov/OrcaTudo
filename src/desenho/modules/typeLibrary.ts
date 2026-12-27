import { create } from 'zustand'
import type { ElementRecord } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { createId, touchMeta } from '@/utils/id'

/*
 * Montagens salvas (paredes, pisos): what the builders make, reused in any drawing. Kept in
 * this browser, like the drawings. Each element drawn keeps its own copy, so deleting a
 * saved one changes nothing.
 */

export interface SavedType {
  id: string
  name: string
}

export interface TypeLibrary<T extends SavedType> {
  types: T[]
  /** The one its tool draws with; null = last configuration */
  activeId: string | null
  setActive: (id: string | null) => void
  /** Creates or replaces. False when the browser refused to store it. */
  save: (type: T) => boolean
  duplicate: (id: string) => void
  remove: (id: string) => void
}

export function createTypeLibrary<T extends SavedType>(key: string, valid: (t: T) => boolean) {
  const load = (): T[] => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? '[]')
      return Array.isArray(raw) ? raw.filter((t) => t?.id && valid(t)) : []
    } catch {
      return []
    }
  }
  const useLibrary = create<TypeLibrary<T>>((set, get) => {
    const store = (types: T[]) => {
      set({ types })
      try {
        localStorage.setItem(key, JSON.stringify(types))
        return true
      } catch {
        return false
      }
    }
    return {
      types: load(),
      activeId: null,
      setActive: (activeId) => set({ activeId }),
      save: (type) => {
        const { types } = get()
        const exists = types.some((t) => t.id === type.id)
        return store(exists ? types.map((t) => (t.id === type.id ? type : t)) : [...types, type])
      },
      duplicate: (id) => {
        const { types } = get()
        const t = types.find((x) => x.id === id)
        if (t) store([...types, { ...structuredClone(t), id: createId(), name: `${t.name} (cópia)` }])
      },
      remove: (id) => {
        if (get().activeId === id) set({ activeId: null })
        store(get().types.filter((t) => t.id !== id))
      },
    }
  })
  // Another tab saved one: show it here too (and don't write over it later).
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== key) return
      const types = load()
      const { activeId } = useLibrary.getState()
      useLibrary.setState({ types, activeId: types.some((t) => t.id === activeId) ? activeId : null })
    })
  }
  return useLibrary
}

/** Puts new props on several elements as a single undo step. */
export function setElementsProps(ids: string[], propsOf: (el: ElementRecord) => Record<string, unknown>) {
  const { elements, setElements } = useEditorStore.getState()
  const set = new Set(ids)
  setElements(
    elements.map((el) => (set.has(el.id) ? { ...el, props: { ...el.props, ...propsOf(el) }, meta: touchMeta(el.meta) } : el)),
  )
}
