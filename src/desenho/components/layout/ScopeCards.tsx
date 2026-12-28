import { chip } from '@/components/builder/BuilderFrame'
import { NumberField } from '@/components/ui/fields'
import { ALL, existingMode, isExisting, onlyFinishes, setPart, type ExistingMode } from '@/engine/existing'
import { registry } from '@/engine/registry'
import { finishUpToCeiling, hasFinishRange, limitsOf, pieceHeight, rangeFaces, setFinishRange } from '@/modules/finishRange'
import { setElementsProps } from '@/modules/typeLibrary'
import type { ElementRecord } from '@/types'
import { formatNumber } from '@/utils/format'

const card = 'rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3'
const title = 'mb-2 text-xs font-semibold text-[var(--color-text)]'
const hint = 'mt-2 text-[11px] leading-snug text-[var(--color-text-muted)]'
const small =
  'w-16 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-1.5 py-1 text-right text-xs tabular-nums outline-none focus:border-[var(--color-accent)]'

const partsOf = (el: ElementRecord) => registry.get(el.type)?.parts?.(el) ?? []

/** What of the element goes to the budget: all of it, only the finishes, or nothing. */
export function ExistingCard({ selected }: { selected: ElementRecord[] }) {
  // The lot has its own choices (limpeza, raspagem…).
  const list = selected.filter((e) => e.type !== 'site')
  if (!list.length) return null
  const ids = list.map((e) => e.id)
  const single = list.length === 1 && selected.length === 1 ? list[0] : null
  const modes = new Set(list.map((e) => existingMode(e, partsOf(e))))
  const mode: ExistingMode | null = modes.size === 1 ? [...modes][0] : null
  const finishable = list.some((e) => partsOf(e).length > 0)
  const parts = single ? partsOf(single) : []

  const choose = (m: ExistingMode) =>
    setElementsProps(ids, (el) => ({ existing: m === 'tudo' ? undefined : m === 'nada' ? [ALL] : onlyFinishes(partsOf(el)) }))

  const options: { id: ExistingMode; label: string; tip: string }[] = [
    { id: 'tudo', label: 'Tudo', tip: 'Vai ser feito do zero' },
    ...(finishable ? [{ id: 'acabamento' as const, label: 'Só o acabamento', tip: 'Já existe no local e vai receber acabamento novo' }] : []),
    { id: 'nada', label: 'Nada, já existe', tip: 'Aparece no desenho e fica fora do orçamento' },
  ]

  return (
    <div className={card} role="group" aria-label="O que entra no orçamento">
      <p className={title}>O que entra no orçamento</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o.id} type="button" title={o.tip} aria-pressed={mode === o.id} onClick={() => choose(o.id)} className={chip(mode === o.id)}>
            {o.label}
          </button>
        ))}
      </div>
      {single && parts.length > 1 && mode !== 'tudo' && (
        <div className="mt-2.5 flex flex-col gap-1">
          {parts.map((p) => (
            <label key={p.id} className="flex items-start gap-2 text-xs">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={!isExisting(single, p.id)}
                onChange={(e) => setElementsProps(ids, (el) => ({ existing: setPart(el, partsOf(el), p.id, !e.target.checked) }))}
              />
              {p.label}
            </label>
          ))}
        </div>
      )}
      {mode !== 'tudo' && (
        <p className={hint}>
          {single && parts.length > 1 ? 'Marcado entra no orçamento. ' : ''}O que já existe aparece em cinza no desenho.
          {mode === 'acabamento' && parts.length === 1 ? ' Escolha abaixo o acabamento que ela vai receber.' : ''}
        </p>
      )}
    </div>
  )
}

/** From where to where the finish goes on each face. */
export function FinishHeightCard({ selected }: { selected: ElementRecord[] }) {
  const list = selected.filter(hasFinishRange)
  if (!list.length) return null
  const ids = list.map((e) => e.id)
  const one = list.length === 1 ? list[0] : null
  const rows = one && one.type === 'wall' ? [{ id: 'a', label: 'Face A' }, { id: 'b', label: 'Face B' }] : [{ id: null, label: one ? 'Pilar' : 'Todas as faces' }]
  const height = Math.max(...list.map(pieceHeight))
  const limited = list.some((e) => rangeFaces(e).some((f) => { const [a, b] = limitsOf(e, f); return a > 0 || b < pieceHeight(e) - 1e-6 }))

  return (
    <div className={card} role="group" aria-label="Altura do revestimento">
      <p className={title}>Altura do revestimento</p>
      {rows.map((r) => {
        const [from, to] = limitsOf(list[0], r.id ?? rangeFaces(list[0])[0])
        const set = (patch: { from?: number; to?: number }) => setFinishRange(ids, (_, face) => (r.id && face !== r.id ? null : patch))
        return (
          <div key={r.label} className="mb-1.5 flex items-center gap-1.5 text-xs">
            <span className="mr-auto">{r.label}</span>
            <span className="text-[var(--color-text-muted)]">de</span>
            <NumberField value={from} min={0} max={to} step={0.05} className={small} ariaLabel={`${r.label}: começa em (m)`} onCommit={(v) => set({ from: v })} />
            <span className="text-[var(--color-text-muted)]">até</span>
            <NumberField value={to} min={from} max={height} step={0.05} className={small} ariaLabel={`${r.label}: vai até (m)`} onCommit={(v) => set({ to: v })} />
            <span className="text-[var(--color-text-muted)]">m</span>
          </div>
        )
      })}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" className={chip(false)} title="Cada face para na altura do forro que encosta nela" onClick={() => finishUpToCeiling(ids)}>
          Até o forro
        </button>
        {limited && (
          <button type="button" className={chip(false)} onClick={() => setFinishRange(ids, () => ({ from: 0, to: undefined }))}>
            Altura toda
          </button>
        )}
      </div>
      <p className={hint}>
        Medida a partir do pé {one?.type === 'column' ? 'do pilar' : 'da parede'} (altura: {formatNumber(height)} m). Fora disso não há acabamento nem custo.
      </p>
    </div>
  )
}
