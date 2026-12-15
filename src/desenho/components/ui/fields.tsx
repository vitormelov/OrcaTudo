import { useEffect, useState, type KeyboardEvent } from 'react'

export const inputClass =
  'w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-3 py-2 text-sm outline-none transition focus:border-[var(--color-accent)]'

function parseDecimal(raw: string): number {
  return Number(raw.replace(',', '.'))
}

function blurOnEnter(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key === 'Enter') e.currentTarget.blur()
  if (e.key === 'Escape') {
    e.currentTarget.dataset.cancel = '1'
    e.currentTarget.blur()
  }
}

/**
 * Numeric input that only commits on blur/Enter (one undo step per edit),
 * accepts comma decimals and clamps to [min, max]. Invalid input reverts.
 */
export function NumberField({
  value,
  onCommit,
  min,
  max,
  step = 0.01,
  className = inputClass,
  ariaLabel,
  autoFocus,
}: {
  value: number
  onCommit: (value: number) => void
  min?: number
  max?: number
  step?: number
  className?: string
  ariaLabel?: string
  autoFocus?: boolean
}) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      onFocus={(e) => e.currentTarget.select()}
      className={className}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          const base = parseDecimal(draft)
          const next = (Number.isFinite(base) ? base : value) + (e.key === 'ArrowUp' ? step : -step)
          setDraft(String(Number((Math.round(next / step) * step).toFixed(4))))
          return
        }
        blurOnEnter(e)
      }}
      onBlur={(e) => {
        if (e.currentTarget.dataset.cancel) {
          delete e.currentTarget.dataset.cancel
          setDraft(String(value))
          return
        }
        let n = parseDecimal(draft)
        if (draft.trim() === '' || !Number.isFinite(n)) {
          setDraft(String(value))
          return
        }
        if (min != null) n = Math.max(min, n)
        if (max != null) n = Math.min(max, n)
        n = Math.round(n * 10000) / 10000
        setDraft(String(n))
        if (n !== value) onCommit(n)
      }}
    />
  )
}

/** Text input that commits on blur/Enter. */
export function TextField({
  value,
  onCommit,
  className = inputClass,
  placeholder,
}: {
  value: string
  onCommit: (value: string) => void
  className?: string
  placeholder?: string
}) {
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])

  return (
    <input
      className={className}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={blurOnEnter}
      onBlur={(e) => {
        if (e.currentTarget.dataset.cancel) {
          delete e.currentTarget.dataset.cancel
          setDraft(value)
          return
        }
        const next = draft.trim()
        if (!next) {
          setDraft(value)
          return
        }
        if (next !== value) onCommit(next)
      }}
    />
  )
}
