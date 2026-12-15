import { useEffect } from 'react'
import { create } from 'zustand'
import { registry } from '@/engine/registry'
import { useEditorStore } from '@/store/editorStore'
import { resetDrawGuard } from '@/utils/drawGuard'
import type { ToolPointerEvent } from '@/engine/types'
import type { Vec2 } from '@/types'
import { MEP_RUN_TOOL_IDS } from '@/data/mepCatalog'

/*
 * Typed dimensions while drawing (like Revit's temporary dimensions): with a drawing in
 * progress, Tab opens the dimension fields, digits type the value, Tab goes to the next
 * field, Enter places the point and Esc leaves the typing.
 */

/** Two corners: width (X) and depth (Y). */
const RECT_TOOLS = new Set(['paving.rect', 'site.rect', 'room.draw', 'excavation.rect', 'locacao.rect', 'yard.estacionamento'])
/** Segment from the last point: its length. */
const CHAIN_TOOLS = new Set(['paving.draw', 'wall.draw', 'beam.draw', 'floor.draw', 'slab.draw', 'site.draw', 'excavation.draw', 'road.draw', 'tapume.draw', ...MEP_RUN_TOOL_IDS, 'locacao.draw'])

export type DimKind = 'rect' | 'chain'

interface DimInputState {
  /** Field being typed (null = not typing) */
  field: number | null
  texts: string[]
}

export const useDimInput = create<DimInputState>(() => ({ field: null, texts: ['', ''] }))

const reset = () => useDimInput.setState({ field: null, texts: ['', ''] })

export function dimKind(toolId: string, draftCount: number): DimKind | null {
  if (RECT_TOOLS.has(toolId) && draftCount === 1) return 'rect'
  if (CHAIN_TOOLS.has(toolId) && draftCount >= 1) return 'chain'
  return null
}

export const DIM_FIELDS: Record<DimKind, string[]> = {
  rect: ['Largura', 'Profundidade'],
  chain: ['Comprimento'],
}

export function parseLength(text: string): number | null {
  const n = Number(text.replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Where the drawing's next point goes: the typed values, in the direction the mouse points to.
 * Null when nothing was typed (the mouse point is used as is).
 */
export function typedPoint(
  kind: DimKind,
  from: Vec2,
  cursor: Vec2 | null,
  texts: string[],
): Vec2 | null {
  const a = parseLength(texts[0] ?? '')
  const b = parseLength(texts[1] ?? '')
  if (a == null && b == null) return null
  const q = cursor ?? [from[0] + 1, from[1] + 1]
  if (kind === 'rect') {
    const dx = q[0] - from[0]
    const dz = q[1] - from[1]
    const w = a ?? Math.abs(dx)
    const d = b ?? Math.abs(dz)
    return [from[0] + (dx < 0 ? -w : w), from[1] + (dz < 0 ? -d : d)]
  }
  if (a == null) return null
  let ux = q[0] - from[0]
  let uz = q[1] - from[1]
  const len = Math.hypot(ux, uz)
  if (len < 1e-6) {
    ux = 1
    uz = 0
  } else {
    ux /= len
    uz /= len
  }
  return [from[0] + ux * a, from[1] + uz * a]
}

function currentKind(): { kind: DimKind; from: Vec2 } | null {
  const s = useEditorStore.getState()
  const kind = dimKind(s.activeToolId, s.draftVertices.length)
  if (!kind) return null
  const from = kind === 'rect' ? s.draftVertices[0] : s.draftVertices[s.draftVertices.length - 1]
  return { kind, from }
}

/** Places the typed point, as if it had been clicked. */
function commit() {
  const ctx = currentKind()
  if (!ctx) return
  const store = useEditorStore.getState()
  const point = typedPoint(ctx.kind, ctx.from, store.snapCursor, useDimInput.getState().texts)
  if (!point) return
  const tool = registry.getTool(store.activeToolId)
  if (!tool?.onPointerDown) return
  resetDrawGuard()
  const event: ToolPointerEvent = {
    point: [point[0], 0, point[1]],
    snapped: point,
    button: 0,
    shiftKey: false,
    nativeEvent: new PointerEvent('pointerdown'),
  }
  tool.onPointerDown(event, {
    toolId: store.activeToolId,
    draftVertices: store.draftVertices,
    measurePoints: store.measurePoints,
  })
  // A chain goes on: the next segment's length can be typed right away.
  const after = currentKind()
  useDimInput.setState({ field: after ? 0 : null, texts: ['', ''] })
}

/** Keyboard for the typed dimensions; runs before the editor's other shortcuts. */
export function useDimInputKeys() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const ctx = currentKind()
      const { field, texts } = useDimInput.getState()
      if (!ctx) {
        if (field !== null) reset()
        return
      }
      const n = DIM_FIELDS[ctx.kind].length
      const take = () => {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
      if (e.key === 'Tab') {
        take()
        if (field === null) useDimInput.setState({ field: 0 })
        else useDimInput.setState({ field: (field + (e.shiftKey ? n - 1 : 1)) % n })
        return
      }
      if (field === null) {
        // Typing a number starts the first field straight away.
        if (/^[0-9]$/.test(e.key)) {
          take()
          useDimInput.setState({ field: 0, texts: [e.key, texts[1]] })
        }
        return
      }
      const set = (text: string) => useDimInput.setState({ texts: texts.map((t, i) => (i === field ? text : t)) })
      const decimal =
        e.key === ',' || e.key === '.' || e.key === 'Decimal' || e.code === 'NumpadDecimal' || e.code === 'Comma' || e.code === 'Period'
      if (/^[0-9]$/.test(e.key) || (decimal && !/[.,]/.test(texts[field]))) {
        take()
        set(texts[field] + (decimal ? ',' : e.key))
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        take()
        set(texts[field].slice(0, -1))
      } else if (e.key === 'Enter') {
        take()
        commit()
      } else if (e.key === 'Escape') {
        // Forget what was typed and let Esc go on to stop the whole action.
        reset()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    // Drawing finished or tool changed: forget what was typed.
    const unsub = useEditorStore.subscribe((s, prev) => {
      if (s.activeToolId !== prev.activeToolId || (s.draftVertices.length === 0 && prev.draftVertices.length > 0)) reset()
    })
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      unsub()
    }
  }, [])
}
