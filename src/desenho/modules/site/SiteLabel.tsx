import { createContext, useContext, type ReactNode } from 'react'
import { create } from 'zustand'
import { Html } from '@react-three/drei'
import { useEditorStore } from '@/store/editorStore'

/*
 * Balão de informação dos objetos do canteiro. A switch on the viewport bar turns them all
 * on or off (remembered between visits); the balão under the mouse comes to the front so it
 * can be read where several overlap, and a click on it selects its element.
 */

const KEY = 'quantifica.labels'

export const useSiteLabels = create<{ on: boolean; hot: string | null; toggle: () => void; setHot: (id: string | null) => void }>((set, get) => ({
  on: localStorage.getItem(KEY) !== 'off',
  hot: null,
  toggle: () => {
    const on = !get().on
    localStorage.setItem(KEY, on ? 'on' : 'off')
    set({ on, hot: null })
  },
  setHot: (hot) => set({ hot }),
}))

/** Inside a preview the element is alone: no balão. */
export const NoSiteLabels = createContext(false)

function forward(ev: PointerEvent | WheelEvent, from: HTMLElement) {
  let node: HTMLElement | null = from.parentElement
  let canvas: HTMLCanvasElement | null = null
  while (node && !canvas) {
    canvas = node.querySelector('canvas')
    node = node.parentElement
  }
  if (!canvas) return
  const copy = ev instanceof WheelEvent ? new WheelEvent(ev.type, ev) : new PointerEvent(ev.type, ev)
  canvas.dispatchEvent(copy)
}

export function SiteLabel({ id, position, children }: { id: string; position: [number, number, number]; children: ReactNode }) {
  const on = useSiteLabels((s) => s.on)
  const hot = useSiteLabels((s) => s.hot === id)
  if (useContext(NoSiteLabels) || !on) return null
  return (
    <Html position={position} center zIndexRange={hot ? [11, 11] : [10, 0]} style={{ pointerEvents: 'none' }}>
      <div
        style={{ pointerEvents: 'auto', transform: hot ? 'scale(1.15)' : undefined, transition: 'transform 80ms' }}
        className={`cursor-pointer rounded ${hot ? 'ring-2 ring-[var(--color-accent)] shadow-lg' : ''}`}
        onMouseEnter={() => useSiteLabels.getState().setHot(id)}
        onMouseLeave={() => useSiteLabels.getState().hot === id && useSiteLabels.getState().setHot(null)}
        // Press and scroll go on to the drawing underneath, so dragging (a portão along its
        // tapume, a vaga…) and zooming still work where a balão sits on top of the object.
        onPointerDown={(e) => forward(e.nativeEvent, e.currentTarget)}
        onWheel={(e) => forward(e.nativeEvent, e.currentTarget)}
        onClick={(e) => {
          e.stopPropagation()
          useEditorStore.getState().selectOne(id)
        }}
        title="Clique para selecionar"
      >
        {children}
      </div>
    </Html>
  )
}
