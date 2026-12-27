import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ToolIcon } from '@/components/ui/ToolIcon'
import { activateTool } from '@/components/layout/activateTool'
import { hasEditTool } from '@/components/layout/tools'
import { useEditorStore } from '@/store/editorStore'
import { INNER, OUTER, sliceAt, slicePath, wheelCenter, WHEEL_TOOLS } from './wheelGeometry'

/** Holding the middle button still this long opens the wheel, ms */
const HOLD = 170
/** Moving more than this before that is a pan, px */
const SLOP = 5
/** The pointer has to move this much after opening before a slice lights up, px */
const WAKE = 8

/** Tools of the wheel that work in the open package. */
function availableTools(): Set<string> {
  const pkg = useEditorStore.getState().activePackage
  return new Set(pkg === 'orcamento' ? [] : WHEEL_TOOLS.filter((t) => hasEditTool(pkg, t.id)).map((t) => t.id))
}

/**
 * Roda de atalhos: hold the middle mouse button still and the wheel opens at the cursor;
 * move towards a tool and let go to pick it. Letting go in the middle, or Esc, cancels.
 * Pressing and dragging right away still pans the view.
 */
export function ToolWheel() {
  const [wheel, setWheel] = useState<{ x: number; y: number; available: Set<string> } | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const activeToolId = useEditorStore((s) => s.activeToolId)

  useEffect(() => {
    let stop: (() => void) | null = null

    const onDown = (down: PointerEvent) => {
      if (stop) {
        // Another button while the wheel is open does nothing.
        if (open) down.stopPropagation()
        return
      }
      if (down.button !== 1 || down.pointerType !== 'mouse' || !(down.target instanceof HTMLCanvasElement)) return
      // A preview in a dialog is not the drawing.
      if (down.target.closest('[role=dialog]')) return

      let last = { x: down.clientX, y: down.clientY }
      let center = last
      let openedAt = last
      let awake = false
      let picked: number | null = null
      let available = new Set<string>()

      const timer = window.setTimeout(() => {
        open = true
        openedAt = last
        center = wheelCenter(last.x, last.y, window.innerWidth, window.innerHeight)
        available = availableTools()
        setHover(null)
        setWheel({ ...center, available })
      }, HOLD)

      const onMove = (ev: PointerEvent) => {
        last = { x: ev.clientX, y: ev.clientY }
        if (!open) {
          if (Math.hypot(ev.clientX - down.clientX, ev.clientY - down.clientY) > SLOP) stop?.()
          return
        }
        // Neither the camera nor the tools see the pointer while the wheel is open.
        ev.stopPropagation()
        if (!awake && Math.hypot(ev.clientX - openedAt.x, ev.clientY - openedAt.y) < WAKE) return
        awake = true
        const i = sliceAt(ev.clientX - center.x, ev.clientY - center.y, WHEEL_TOOLS.length)
        picked = i !== null && available.has(WHEEL_TOOLS[i].id) ? i : null
        setHover(picked)
      }
      const onUp = (ev: PointerEvent) => {
        if (ev.buttons & 4) return // another button went up; the middle one is still held
        const tool = open && picked !== null ? WHEEL_TOOLS[picked].id : null
        stop?.()
        if (tool) activateTool(tool)
      }
      const onKey = (ev: KeyboardEvent) => {
        if (!open) return
        ev.preventDefault()
        ev.stopPropagation()
        if (ev.key === 'Escape') stop?.()
      }
      const cancel = () => stop?.()

      stop = () => {
        window.clearTimeout(timer)
        window.removeEventListener('pointermove', onMove, true)
        window.removeEventListener('pointerup', onUp, true)
        window.removeEventListener('pointercancel', cancel, true)
        window.removeEventListener('keydown', onKey, true)
        window.removeEventListener('blur', cancel)
        stop = null
        open = false
        setWheel(null)
        setHover(null)
      }
      window.addEventListener('pointermove', onMove, true)
      window.addEventListener('pointerup', onUp, true)
      window.addEventListener('pointercancel', cancel, true)
      window.addEventListener('keydown', onKey, true)
      window.addEventListener('blur', cancel)
    }
    let open = false

    // The browser's own middle-click scrolling must not start.
    const noAutoscroll = (e: MouseEvent) => {
      if (e.button === 1 && e.target instanceof HTMLCanvasElement) e.preventDefault()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('mousedown', noAutoscroll)
    return () => {
      stop?.()
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('mousedown', noAutoscroll)
    }
  }, [])

  if (!wheel) return null
  const size = OUTER * 2 + 8
  const iconRadius = (INNER + OUTER) / 2 + 4

  return createPortal(
    <div
      className="pointer-events-none fixed z-[1100] select-none"
      style={{ left: wheel.x - size / 2, top: wheel.y - size / 2, width: size, height: size }}
      role="menu"
      aria-label="Roda de atalhos"
    >
      <svg
        width={size}
        height={size}
        viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
        className="absolute inset-0 drop-shadow-lg"
      >
        {WHEEL_TOOLS.map((t, i) => (
          <path
            key={t.id}
            d={slicePath(i, WHEEL_TOOLS.length)}
            fill={hover === i ? (t.id === 'delete' ? 'var(--color-danger)' : 'var(--color-accent)') : 'var(--color-surface)'}
            fillOpacity={hover === i ? 1 : 0.95}
            stroke="var(--color-border)"
            strokeWidth={1.5}
          />
        ))}
      </svg>
      {WHEEL_TOOLS.map((t, i) => {
        const a = (i * 2 * Math.PI) / WHEEL_TOOLS.length
        const color =
          hover === i ? 'text-white' : activeToolId === t.id ? 'text-[var(--color-accent)]' : 'text-[var(--color-text)]'
        return (
          <div
            key={t.id}
            role="menuitem"
            aria-disabled={!wheel.available.has(t.id)}
            className={`absolute flex w-[76px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-0.5 ${color} ${
              wheel.available.has(t.id) ? '' : 'opacity-30'
            }`}
            style={{ left: size / 2 + Math.sin(a) * iconRadius, top: size / 2 - Math.cos(a) * iconRadius }}
          >
            <ToolIcon name={t.icon} />
            <span className="text-[11px] font-medium">{t.label}</span>
          </div>
        )
      })}
    </div>,
    document.body,
  )
}
