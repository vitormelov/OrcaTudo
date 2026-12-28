import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { budgetToCsv, downloadText, groupByPackage, slugify } from '@/engine/budget'
import { useEditorStore } from '@/store/editorStore'
import { formatArea, formatCurrency, formatNumber } from '@/utils/format'

/** Full budget sheet: prints to PDF (browser print) and exports CSV for Excel. */
export function BudgetReport({ onClose }: { onClose: () => void }) {
  const project = useEditorStore((s) => s.project)
  const summary = useEditorStore((s) => s.summary)
  const bdi = useEditorStore((s) => s.budget.bdi)
  const levels = useEditorStore((s) => s.levels)
  const groups = useMemo(() => groupByPackage(summary.lineItems), [summary.lineItems])
  const meta = project?.meta

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const exportCsv = () => {
    downloadText(`orcamento-${slugify(meta?.name ?? 'projeto')}.csv`, budgetToCsv(groups, summary, bdi))
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[1100] flex items-start justify-center overflow-y-auto bg-black/40 p-6 print:static print:block print:bg-white print:p-0"
      onClick={onClose}
    >
      <div
        className="print-area w-full max-w-4xl rounded-[var(--radius-lg)] bg-white shadow-2xl print:max-w-none print:rounded-none print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-6 py-3 print:hidden">
          <p className="text-sm font-semibold">Relatório do orçamento</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-sm hover:bg-[var(--color-bg)]"
            >
              Exportar CSV (Excel)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90"
            >
              Imprimir / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-[var(--radius-sm)] px-2 py-1.5 text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-bg)]"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="px-8 py-6 text-[var(--color-text)]">
          <header className="flex items-start justify-between gap-6 border-b border-[var(--color-border)] pb-4">
            <div>
              <p className="text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
                Orçamento preliminar
              </p>
              <h2 className="mt-1 text-2xl font-bold">{meta?.name ?? 'Projeto'}</h2>
              <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                {[meta?.client && `Cliente: ${meta.client}`, [meta?.city, meta?.state].filter(Boolean).join(' / ')]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </p>
            </div>
            <div className="text-right text-sm text-[var(--color-text-muted)]">
              <p>{new Date().toLocaleDateString('pt-BR')}</p>
              <p>
                {levels.length} pavimento(s) · {formatArea(summary.floorsArea)} de piso
              </p>
            </div>
          </header>

          <table className="mt-4 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-left text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
                <th className="py-2 pr-2 font-medium">Código</th>
                <th className="py-2 pr-2 font-medium">Descrição</th>
                <th className="py-2 pr-2 text-right font-medium">Qtd.</th>
                <th className="py-2 pr-2 font-medium">Un.</th>
                <th className="py-2 pr-2 text-right font-medium">Preço unit.</th>
                <th className="py-2 text-right font-medium">Subtotal</th>
              </tr>
            </thead>
            {groups.flatMap((p) => [
              <tbody key={p.pkg}>
                <tr>
                  <td colSpan={5} className="border-b-2 border-[var(--color-text)] px-1 pb-1 pt-4 text-sm font-bold">
                    {p.label}
                  </td>
                  <td className="border-b-2 border-[var(--color-text)] px-1 pb-1 pt-4 text-right text-sm font-bold tabular-nums">
                    {formatCurrency(p.subtotal)}
                  </td>
                </tr>
              </tbody>,
              ...p.categories.map((g) => (
              <tbody key={`${p.pkg}-${g.category}`} className="break-inside-avoid">
                <tr className="bg-[var(--color-bg)]">
                  <td colSpan={5} className="px-1 py-1.5 text-xs font-semibold uppercase tracking-wide">
                    {g.label}
                  </td>
                  <td className="px-1 py-1.5 text-right text-xs font-semibold tabular-nums">
                    {formatCurrency(g.subtotal)}
                  </td>
                </tr>
                {g.items.map((i) => (
                  <tr key={i.code} className="border-b border-[var(--color-border)] align-top">
                    <td className="py-1.5 pr-2 text-xs tabular-nums text-[var(--color-text-muted)]">{i.code}</td>
                    <td className="py-1.5 pr-2">{i.description}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{formatNumber(i.quantity)}</td>
                    <td className="py-1.5 pr-2">{i.unit}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{formatCurrency(i.unitPrice)}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatCurrency(i.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
              )),
            ])}
          </table>

          <div className="ml-auto mt-4 w-72 text-sm">
            {groups.map((p) => (
              <div key={p.pkg} className="flex justify-between py-1">
                <span className="text-[var(--color-text-muted)]">{p.label}</span>
                <span className="tabular-nums">{formatCurrency(p.subtotal)}</span>
              </div>
            ))}
            <div className="flex justify-between py-1">
              <span className="text-[var(--color-text-muted)]">Custo direto</span>
              <span className="tabular-nums">{formatCurrency(summary.directTotal)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--color-text-muted)]">BDI ({formatNumber(bdi)}%)</span>
              <span className="tabular-nums">{formatCurrency(summary.bdiValue)}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-[var(--color-text)] pt-2 text-base font-bold">
              <span>Total</span>
              <span className="tabular-nums">{formatCurrency(summary.estimatedTotal)}</span>
            </div>
          </div>

          <p className="mt-8 text-xs leading-relaxed text-[var(--color-text-muted)]">
            Estimativa preliminar gerada a partir do modelo. Preços de referência fictícios (base
            SEINFRA simulada) e eventuais ajustes feitos no projeto. Não substitui orçamento
            executivo.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
