import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

/** Closes a menu on a press outside it or on Esc. */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close.current()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    // Defer so the click that opened the menu doesn't close it.
    const t = setTimeout(() => window.addEventListener('mousedown', onDown))
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [ref, open])
}

const MARGIN = 12

/** Menu of a toolbar button, beside it. Moves up when it would go past the bottom of the screen. */
export function Flyout({ top, left, label, className, onClose, children }: {
  top: number
  left: number
  label: string
  className: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [y, setY] = useState(top)
  useDismiss(ref, true, onClose)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const place = () => setY(Math.max(MARGIN, Math.min(top, window.innerHeight - el.offsetHeight - MARGIN)))
    place()
    const watch = new ResizeObserver(place)
    watch.observe(el)
    window.addEventListener('resize', place)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [top])
  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      style={{ top: y, left, maxHeight: `calc(100vh - ${MARGIN * 2}px)` }}
      className={`fixed z-50 overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white shadow-[var(--shadow-md)] ${className}`}
    >
      {children}
    </div>
  )
}

export const barButton =
  'whitespace-nowrap rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium text-[var(--color-text-muted)] transition hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
export const barButtonOn = 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'

/** Button of the view bar that opens a panel under it. */
export function BarMenu({ label, title, on = false, align = 'left', width, children }: {
  label: ReactNode
  title: string
  on?: boolean
  align?: 'left' | 'right'
  width: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))
  return (
    <div ref={ref} className="relative">
      <button type="button" title={title} aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`${barButton} flex items-center gap-1 ${on || open ? barButtonOn : ''}`}>
        {label}
        <span className="text-[8px] opacity-60">▼</span>
      </button>
      {/* Hidden, not unmounted: a dialog opened from here outlives the menu. */}
      <div
        className={`absolute top-full z-40 mt-1.5 max-h-[70vh] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white shadow-[var(--shadow-md)] ${width} ${align === 'right' ? 'right-0' : 'left-0'} ${open ? '' : 'hidden'}`}
      >
        {children}
      </div>
    </div>
  )
}
