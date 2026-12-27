import { useState } from 'react'
import { Flyout } from '@/components/ui/Flyout'
import type { SavedType } from '@/modules/typeLibrary'

/** Menu of a drawing button: which saved one to draw with, and the way to the builder. */
export function SavedTypesFlyout<T extends SavedType>({
  top,
  left,
  label,
  common,
  newLabel,
  removeHint,
  types,
  activeId,
  swatch,
  describe,
  onPick,
  onNew,
  onEdit,
  onDuplicate,
  onRemove,
  onClose,
}: {
  top: number
  left: number
  label: string
  /** Name of the option with no saved one */
  common: string
  newLabel: string
  removeHint: string
  types: T[]
  activeId: string | null
  swatch: (t: T) => React.ReactNode
  describe: (t: T) => string
  onPick: (id: string | null) => void
  onNew: () => void
  onEdit: (id: string) => void
  onDuplicate: (id: string) => void
  onRemove: (id: string) => void
  onClose: () => void
}) {
  const [removing, setRemoving] = useState<string | null>(null)
  const then = (act: () => void) => () => {
    act()
    onClose()
  }
  const row = (on: boolean) =>
    `flex min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-md)] px-2 py-1.5 text-left transition hover:bg-[var(--color-bg)] ${on ? 'bg-[var(--color-accent-soft)]' : ''}`
  const small = 'rounded px-1 py-0.5 text-[11px] text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'

  return (
    <Flyout top={top} left={left} label={label} onClose={onClose} className="flex w-72 flex-col p-1.5">
      <p className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Desenhar com</p>
      <button type="button" role="menuitemradio" aria-checked={activeId === null} onClick={then(() => onPick(null))} className={`${row(activeId === null)} shrink-0 grow-0`}>
        <span className="min-w-0">
          <span className="block text-sm font-medium">{common}</span>
          <span className="block text-[11px] text-[var(--color-text-muted)]">Com a última configuração usada no painel</span>
        </span>
      </button>

      <div className="min-h-0 overflow-y-auto">
        {types.map((t) => (
          <div key={t.id} className="mt-0.5">
            <button type="button" role="menuitemradio" aria-checked={activeId === t.id} onClick={then(() => onPick(t.id))} className={`${row(activeId === t.id)} w-full`}>
              {swatch(t)}
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{t.name}</span>
                <span className="block text-[11px] leading-snug text-[var(--color-text-muted)]">{describe(t)}</span>
              </span>
            </button>
            <div className="flex gap-1 pl-11">
              {removing === t.id ? (
                <>
                  <button type="button" onClick={() => onRemove(t.id)} className="rounded px-1 py-0.5 text-[11px] font-semibold text-[var(--color-danger)]">
                    Excluir “{t.name}”
                  </button>
                  <button type="button" onClick={() => setRemoving(null)} className={small}>
                    Manter
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={then(() => onEdit(t.id))} className={small}>
                    Editar
                  </button>
                  <button type="button" onClick={() => onDuplicate(t.id)} className={small}>
                    Duplicar
                  </button>
                  <button type="button" onClick={() => setRemoving(t.id)} title={removeHint} className={small}>
                    Excluir
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={then(onNew)}
        className="mt-1.5 shrink-0 rounded-[var(--radius-md)] bg-[var(--color-accent)] px-3 py-2 text-sm font-semibold text-white transition hover:opacity-90"
      >
        {newLabel}
      </button>
    </Flyout>
  )
}
