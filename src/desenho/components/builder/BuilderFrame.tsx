import { useEffect, useRef, useState } from 'react'

/* Shared by the builders (parede, piso): the dialog with the piece turning on one side. */

export const chip = (on: boolean) =>
  `rounded-full border px-2.5 py-1 text-xs transition ${
    on
      ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] font-medium text-[var(--color-accent)]'
      : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
  }`
export const heading = 'mb-2 text-sm font-semibold text-[var(--color-text)]'
export const caption = 'mb-1 block text-xs text-[var(--color-text-muted)]'

export function BuilderFrame({
  label,
  dirty,
  peelLabel = 'Mostrar camadas',
  onClose,
  preview,
  note,
  footer,
  children,
}: {
  label: string
  /** Something would be lost by closing: asks first */
  dirty: boolean
  /** The second switch of the preview; null = there is none */
  peelLabel?: string | null
  onClose: () => void
  preview: (view: { spin: boolean; peel: boolean }) => React.ReactNode
  /** Small remark over the preview */
  note?: string
  /** Buttons at the bottom; `tryClose` asks before dropping changes */
  footer: (tryClose: () => void) => React.ReactNode
  children: React.ReactNode
}) {
  const [spin, setSpin] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [peel, setPeel] = useState(true)
  const [discarding, setDiscarding] = useState(false)

  const tryClose = () => (dirty ? setDiscarding(true) : onClose())
  // Esc once stops (asking first when something would be lost); again, leaves for good.
  const onEsc = useRef(tryClose)
  onEsc.current = discarding ? onClose : tryClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat) onEsc.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/45 p-4" onMouseDown={(e) => e.target === e.currentTarget && tryClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="flex max-h-full w-full max-w-[1080px] flex-col overflow-hidden rounded-[var(--radius-lg)] bg-white text-[var(--color-text)] shadow-[var(--shadow-md)] md:h-[720px] md:flex-row"
      >
        <div className="relative h-64 shrink-0 bg-[radial-gradient(circle_at_50%_45%,#46505f,#14171c_75%)] md:h-auto md:w-[44%]">
          {preview({ spin, peel })}
          {note && <p className="pointer-events-none absolute inset-x-3 top-3 text-[11px] text-white/70">{note}</p>}
          <div className="absolute inset-x-3 bottom-3 flex items-center gap-2">
            {[
              { label: spin ? 'Parar' : 'Girar', on: spin, act: () => setSpin((v) => !v) },
              ...(peelLabel ? [{ label: peelLabel, on: peel, act: () => setPeel((v) => !v) }] : []),
            ].map((b, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={b.on}
                onClick={b.act}
                className={`rounded-full px-3 py-1 text-xs font-medium ${b.on ? 'bg-white text-[#14171c]' : 'bg-white/15 text-white hover:bg-white/25'}`}
              >
                {b.label}
              </button>
            ))}
            <span className="ml-auto text-[11px] text-white/70">Arraste para girar</span>
          </div>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">{children}</div>
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] px-5 py-3">
            {discarding ? (
              <>
                <span className="mr-auto text-sm">Sair sem guardar o que você mudou? Esc de novo descarta.</span>
                <Button onClick={() => setDiscarding(false)}>Continuar editando</Button>
                <Button onClick={onClose} danger>
                  Descartar
                </Button>
              </>
            ) : (
              footer(tryClose)
            )}
          </footer>
        </div>
      </div>
    </div>
  )
}

export function Button({ children, onClick, primary, danger, disabled }: { children: React.ReactNode; onClick: () => void; primary?: boolean; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`rounded-[var(--radius-sm)] px-4 py-2 text-sm font-medium transition disabled:opacity-40 ${
        primary
          ? 'bg-[var(--color-accent)] text-white hover:opacity-90'
          : danger
            ? 'bg-[var(--color-danger)] text-white hover:opacity-90'
            : 'border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-bg)]'
      }`}
    >
      {children}
    </button>
  )
}

export function ColorInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input
      type="color"
      aria-label={label}
      title={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-7 w-9 shrink-0 cursor-pointer rounded border border-[var(--color-border)] bg-white p-0.5"
    />
  )
}
