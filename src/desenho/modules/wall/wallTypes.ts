import { create } from 'zustand'
import type { ElementRecord } from '@/types'
import type { WallBand } from '@/geometry/wallBands'
import { useEditorStore } from '@/store/editorStore'
import { createId, touchMeta } from '@/utils/id'

/*
 * Paredes salvas: what a wall is made of (block, thickness, bands of finish of each face),
 * put together in the builder and reused in any drawing. Kept in this browser, like the
 * drawings. Each wall drawn keeps its own copy, so deleting a saved wall changes nothing.
 */

const KEY = 'orcaobra.paredes'

export interface WallType {
  id: string
  name: string
  material: string
  thickness: number
  height: number
  bands: { a: WallBand[]; b: WallBand[] }
}

function load(): WallType[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((t) => t?.id && t.bands?.a?.length && t.bands?.b?.length) : []
  } catch {
    return []
  }
}

interface WallTypesState {
  types: WallType[]
  /** Saved wall the Parede tool draws with; null = last configuration */
  activeId: string | null
  setActive: (id: string | null) => void
  /** Creates or replaces. False when the browser refused to store it. */
  save: (type: WallType) => boolean
  duplicate: (id: string) => void
  remove: (id: string) => void
}

export const useWallTypes = create<WallTypesState>((set, get) => {
  const store = (types: WallType[]) => {
    set({ types })
    try {
      localStorage.setItem(KEY, JSON.stringify(types))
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

// Another tab saved a wall: show it here too (and don't write over it later).
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    const types = load()
    const { activeId } = useWallTypes.getState()
    useWallTypes.setState({ types, activeId: types.some((t) => t.id === activeId) ? activeId : null })
  })
}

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
  setWallsProps([id], (el) => {
    const swap = (v: unknown) => {
      if (!v || typeof v !== 'object') return undefined
      const { a, b } = v as { a?: unknown; b?: unknown }
      return { ...(b !== undefined && { a: b }), ...(a !== undefined && { b: a }) }
    }
    return { faceBands: swap(el.props.faceBands), faceFinishes: swap(el.props.faceFinishes), wallFlipped: !el.props.wallFlipped }
  })
}

export function activeWallTypeProps(): Record<string, unknown> | null {
  const { types, activeId } = useWallTypes.getState()
  const t = types.find((x) => x.id === activeId)
  return t ? wallTypeProps(t) : null
}

/** Puts new props on several walls as a single undo step. */
export function setWallsProps(ids: string[], propsOf: (el: ElementRecord) => Record<string, unknown>) {
  const { elements, setElements } = useEditorStore.getState()
  const set = new Set(ids)
  setElements(
    elements.map((el) =>
      set.has(el.id) ? { ...el, props: { ...el.props, ...propsOf(el) }, meta: touchMeta(el.meta) } : el,
    ),
  )
}

/** Walls of this drawing still equal to the saved one (not edited by hand since). */
export const wallsOfType = (elements: ElementRecord[], typeId: string) =>
  elements.filter((e) => e.type === 'wall' && e.props.wallTypeId === typeId)

/** Takes the saved wall's new version to the walls drawn with it; a height set by hand stays. */
export function updateWallsOfType(type: WallType, previousHeight: number) {
  const ids = wallsOfType(useEditorStore.getState().elements, type.id).map((e) => e.id)
  setWallsProps(ids, (el) => ({
    ...wallTypePropsFor(el, type),
    ...(Number(el.props.height) === previousHeight && { height: type.height }),
  }))
  return ids.length
}
