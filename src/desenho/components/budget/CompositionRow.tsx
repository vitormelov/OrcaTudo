import { useState } from 'react'
import { INSUMO_TYPE_LABELS } from '@/data/costCatalog'
import { costCatalogService, type PricedCatalog } from '@/services/costCatalog'
import type { InsumoType, QuantityLineItem } from '@/types'
import { formatCurrency, formatNumber } from '@/utils/format'
import { ComposicaoDoServico } from './TrocarComposicao'

export const INSUMO_TYPE_STYLE: Record<InsumoType, string> = {
  material: 'bg-sky-50 text-sky-700',
  mao_de_obra: 'bg-amber-50 text-amber-700',
  equipamento: 'bg-violet-50 text-violet-700',
}

export function InsumoTypeChip({ type }: { type: InsumoType }) {
  return (
    <span className={`rounded px-1.5 py-px text-[10px] font-medium ${INSUMO_TYPE_STYLE[type]}`}>
      {INSUMO_TYPE_LABELS[type]}
    </span>
  )
}

/**
 * One budget line (a composition × quantity). Click to open the insumos that make it up:
 * coefficient per unit, consumed quantity, price and total.
 */
export function CompositionRow({
  item,
  catalog,
  defaultOpen = false,
  compact = false,
}: {
  item: QuantityLineItem
  catalog: PricedCatalog
  defaultOpen?: boolean
  compact?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const rows = open ? costCatalogService.breakdown(item.code, item.quantity, catalog) : []

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left transition hover:bg-[var(--color-bg)]"
        aria-expanded={open}
      >
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--color-accent)]">
            <span className="mr-1 inline-block w-3 text-[var(--color-text-muted)]">{open ? '▾' : '▸'}</span>
            {item.code}
          </p>
          <p className="mt-0.5 text-sm leading-snug">{item.description}</p>
          {(item.reason || item.ruleId) && (
            <p className="mt-1 flex items-start gap-1.5 text-xs leading-snug text-[var(--color-text-muted)]">
              {item.ruleId && (
                <span
                  className="shrink-0 rounded bg-violet-50 px-1 py-px text-[10px] font-medium text-violet-700"
                  title="Serviço incluído automaticamente a partir do modelo"
                >
                  deduzido
                </span>
              )}
              {item.reason && <span>{item.reason}</span>}
            </p>
          )}
          <p className="mt-1 text-xs tabular-nums text-[var(--color-text-muted)]">
            {formatNumber(item.quantity)} {item.unit} × {formatCurrency(item.unitPrice)}/{item.unit}
          </p>
        </div>
        <p className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(item.subtotal)}</p>
      </button>
      <ComposicaoDoServico servico={item} resolucao={catalog.resolucoes?.get(item.code)} />

      {open && (
        <div className="border-t border-[var(--color-border)] px-3 py-2">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            Insumos da composição
          </p>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wide text-[var(--color-text-muted)]">
                <th className="pb-1 font-medium">Insumo</th>
                {!compact && <th className="pb-1 text-right font-medium">Coef.</th>}
                <th className="pb-1 text-right font-medium">Qtd.</th>
                {!compact && <th className="pb-1 text-right font-medium">Preço</th>}
                <th className="pb-1 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.insumo.code} className="border-t border-[var(--color-border)] align-top">
                  <td className="py-1 pr-2">
                    <span className="block leading-snug">{r.insumo.description}</span>
                    <span className="mt-0.5 flex items-center gap-1">
                      <InsumoTypeChip type={r.insumo.type} />
                      {compact && (
                        <span className="tabular-nums text-[var(--color-text-muted)]">
                          {formatCurrency(r.insumo.price)}/{r.insumo.unit}
                        </span>
                      )}
                      {r.insumo.overridden && (
                        <span className="rounded bg-amber-50 px-1 text-[10px] text-amber-700">editado</span>
                      )}
                    </span>
                  </td>
                  {!compact && (
                    <td className="py-1 pr-2 text-right tabular-nums text-[var(--color-text-muted)]">
                      {formatNumber(r.coef, 3)}
                    </td>
                  )}
                  <td className="whitespace-nowrap py-1 pr-2 text-right tabular-nums">
                    {formatNumber(r.quantity)} {r.insumo.unit}
                  </td>
                  {!compact && (
                    <td className="whitespace-nowrap py-1 pr-2 text-right tabular-nums">
                      {formatCurrency(r.insumo.price)}
                    </td>
                  )}
                  <td className="whitespace-nowrap py-1 text-right font-medium tabular-nums">
                    {formatCurrency(r.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** Material / mão de obra / equipamento split of a set of lines. */
export function costByType(lines: QuantityLineItem[], catalog: PricedCatalog): Record<InsumoType, number> {
  const out: Record<InsumoType, number> = { material: 0, mao_de_obra: 0, equipamento: 0 }
  for (const line of lines) {
    for (const r of costCatalogService.breakdown(line.code, line.quantity, catalog)) {
      out[r.insumo.type] += r.total
    }
  }
  return out
}

export function TypeSplitBar({ split }: { split: Record<InsumoType, number> }) {
  const total = split.material + split.mao_de_obra + split.equipamento || 1
  const types: InsumoType[] = ['material', 'mao_de_obra', 'equipamento']
  const colors: Record<InsumoType, string> = {
    material: 'bg-sky-500',
    mao_de_obra: 'bg-amber-500',
    equipamento: 'bg-violet-500',
  }
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-[var(--color-bg)]">
        {types.map((t) => (
          <div key={t} className={colors[t]} style={{ width: `${(split[t] / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--color-text-muted)]">
        {types.map((t) => (
          <span key={t} className="flex items-center gap-1 tabular-nums">
            <span className={`inline-block h-2 w-2 rounded-full ${colors[t]}`} />
            {INSUMO_TYPE_LABELS[t]} {formatCurrency(split[t])} ({formatNumber((split[t] / total) * 100, 0)}%)
          </span>
        ))}
      </div>
    </div>
  )
}
