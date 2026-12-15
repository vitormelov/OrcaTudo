import { useMemo, useState } from 'react'
import {
  aggregateInsumos,
  budgetToCsv,
  downloadText,
  groupByPackage,
  insumosToCsv,
  slugify,
  type PackageGroup,
} from '@/engine/budget'
import { pricingFor, useEditorStore } from '@/store/editorStore'
import { formatArea, formatCurrency, formatLength, formatNumber } from '@/utils/format'
import { NumberField } from '@/components/ui/fields'
import { BudgetReport } from '@/components/layout/BudgetReport'
import { AssistantPanel } from '@/components/budget/AssistantPanel'
import {
  CompositionRow,
  costByType,
  InsumoTypeChip,
  TypeSplitBar,
} from '@/components/budget/CompositionRow'
import { INSUMO_TYPE_LABELS } from '@/data/costCatalog'
import type { InsumoType, PackageId, QuantityLineItem } from '@/types'

const sumCode = (lines: QuantityLineItem[], test: (code: string) => boolean) =>
  lines.filter((l) => test(l.code)).reduce((a, l) => a + l.quantity, 0)

/** The "Orçamento" workspace: the whole project's budget, apart from the modeling views. */
export function BudgetView() {
  const project = useEditorStore((s) => s.project)
  const summary = useEditorStore((s) => s.summary)
  const bdi = useEditorStore((s) => s.budget.bdi)
  const setBdi = useEditorStore((s) => s.setBdi)
  const setActivePackage = useEditorStore((s) => s.setActivePackage)
  const catalog = useEditorStore((s) => pricingFor(s.budget))
  const view = useEditorStore((s) => s.budgetTab)
  const setView = useEditorStore((s) => s.setBudgetTab)
  const [reportOpen, setReportOpen] = useState(false)

  const packages = useMemo(() => groupByPackage(summary.lineItems), [summary.lineItems])
  const split = useMemo(() => costByType(summary.lineItems, catalog), [summary.lineItems, catalog])
  const byPkg = (pkg: PackageId) => packages.find((p) => p.pkg === pkg)?.subtotal ?? 0
  const lines = summary.lineItems
  const name = project?.meta.name ?? 'projeto'

  const siteStats = [
    { label: 'Terreno', value: formatArea(sumCode(lines, (c) => c === '01.001.001')) },
    { label: 'Tapume', value: formatArea(sumCode(lines, (c) => c === '01.002.001' || c === '01.002.002')) },
    { label: 'Locação da obra', value: formatArea(sumCode(lines, (c) => c === '01.005.001')) },
    { label: 'Barracões', value: formatArea(sumCode(lines, (c) => c === '01.006.001')) },
    { label: 'Containers', value: `${formatNumber(lines.filter((l) => l.code === '01.007.020').reduce((a, l) => a + l.quantity, 0), 0)} un` },
    { label: 'Arruamentos', value: formatArea(sumCode(lines, (c) => c.startsWith('01.008.'))) },
  ]
  const earthStats = [
    { label: 'Escavação', value: `${formatNumber(sumCode(lines, (c) => c === '03.001.030' || c === '03.001.002'))} m³` },
    { label: 'Bota-fora', value: `${formatNumber(sumCode(lines, (c) => c === '03.001.020'))} m³` },
  ]
  const structuralStats = [
    { label: 'Concreto', value: `${formatNumber(sumCode(lines, (c) => c === '05.001.001'))} m³` },
    { label: 'Aço', value: `${formatNumber(sumCode(lines, (c) => c === '05.003.001'), 0)} kg` },
    { label: 'Formas', value: formatArea(sumCode(lines, (c) => c.startsWith('05.002.'))) },
    { label: 'Escavação', value: `${formatNumber(sumCode(lines, (c) => c === '03.001.001'))} m³` },
  ]
  const instLines = lines.filter((l) => l.code.startsWith('10.'))
  const instStats = [
    { label: 'Pontos', value: `${formatNumber(instLines.filter((l) => l.unit === 'un').reduce((a, l) => a + l.quantity, 0), 0)} un` },
    { label: 'Tubos e eletrodutos', value: formatLength(instLines.filter((l) => l.unit === 'm').reduce((a, l) => a + l.quantity, 0)) },
  ]
  const archStats = [
    { label: 'Pisos', value: formatArea(summary.floorsArea) },
    { label: 'Paredes', value: formatArea(summary.wallsArea) },
    { label: 'Forros', value: formatArea(summary.ceilingsArea) },
    { label: 'Rodapés', value: formatLength(summary.skirtingLength) },
    { label: 'Esquadrias', value: `${summary.doorsCount} portas · ${summary.windowsCount} janelas` },
  ]

  if (lines.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-lg font-semibold">O orçamento ainda está vazio</p>
        <p className="max-w-md text-sm text-[var(--color-text-muted)]">
          Comece delimitando o terreno e depois modele a obra. Cada elemento entra aqui com suas
          composições e insumos — e o assistente inclui sozinho o que ele exige (tapume,
          escavação, escoras…).
        </p>
        <button
          type="button"
          onClick={() => setActivePackage('terreno')}
          className="mt-2 rounded-[var(--radius-md)] bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
        >
          Delimitar o terreno
        </button>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-5 px-6 py-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--color-text-muted)]">Orçamento da obra</p>
            <h2 className="text-2xl font-bold">{name}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadText(`orcamento-${slugify(name)}.csv`, budgetToCsv(packages, summary, bdi))}
              className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm hover:bg-[var(--color-bg)]"
            >
              CSV serviços
            </button>
            <button
              type="button"
              onClick={() =>
                downloadText(`insumos-${slugify(name)}.csv`, insumosToCsv(aggregateInsumos(lines, catalog)))
              }
              className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm hover:bg-[var(--color-bg)]"
            >
              CSV insumos
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-sm font-semibold text-white hover:opacity-90"
            >
              Relatório / PDF
            </button>
          </div>
        </header>

        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
          <PackageCard
            title="Canteiro"
            value={byPkg('terreno')}
            total={summary.directTotal}
            stats={siteStats}
            onOpen={() => setActivePackage('terreno')}
          />
          <PackageCard
            title="Terraplenagem"
            value={byPkg('terraplenagem')}
            total={summary.directTotal}
            stats={earthStats}
            onOpen={() => setActivePackage('terraplenagem')}
          />
          <PackageCard
            title="Estrutural"
            value={byPkg('estrutural')}
            total={summary.directTotal}
            stats={structuralStats}
            onOpen={() => setActivePackage('estrutural')}
          />
          <PackageCard
            title="Arquitetura"
            value={byPkg('arquitetura')}
            total={summary.directTotal}
            stats={archStats}
            onOpen={() => setActivePackage('arquitetura')}
          />
          <PackageCard
            title="Instalações"
            value={byPkg('instalacoes')}
            total={summary.directTotal}
            stats={instStats}
            onOpen={() => setActivePackage('instalacoes')}
          />
          <div className="flex flex-col rounded-[var(--radius-lg)] border border-[var(--color-accent)] bg-[var(--color-accent-soft)] p-4">
            <Line label="Custo direto" value={formatCurrency(summary.directTotal)} />
            <div className="flex items-center justify-between py-1 text-sm">
              <span className="flex items-center gap-1.5 text-[var(--color-text-muted)]">
                BDI
                <NumberField
                  value={bdi}
                  min={0}
                  max={100}
                  step={0.5}
                  ariaLabel="BDI em porcentagem"
                  className="w-16 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-1.5 py-0.5 text-right text-sm tabular-nums outline-none focus:border-[var(--color-accent)]"
                  onCommit={setBdi}
                />
                %
              </span>
              <span className="font-medium tabular-nums">{formatCurrency(summary.bdiValue)}</span>
            </div>
            <div className="mt-auto flex items-baseline justify-between border-t border-[var(--color-accent)]/30 pt-2">
              <span className="text-sm font-semibold">Valor estimado</span>
              <span className="text-2xl font-bold tabular-nums text-[var(--color-accent)]">
                {formatCurrency(summary.estimatedTotal)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            Composição do custo direto
          </p>
          <TypeSplitBar split={split} />
        </div>

        <div className="flex gap-1 border-b border-[var(--color-border)]">
          {(
            [
              ['assistente', `Assistente${summary.alerts.length ? ` · ${summary.alerts.length} pendência(s)` : ''}`],
              ['servicos', 'Serviços (composições)'],
              ['insumos', 'Insumos'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
                view === id
                  ? 'border-[var(--color-accent)] text-[var(--color-text)]'
                  : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {view === 'assistente' ? (
          <AssistantPanel />
        ) : view === 'servicos' ? (
          <ServicesList packages={packages} />
        ) : (
          <InsumosTable lines={lines} />
        )}
      </div>
      {reportOpen && <BudgetReport onClose={() => setReportOpen(false)} />}
    </div>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-1 text-sm">
      <span className="text-[var(--color-text-muted)]">{label}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  )
}

function PackageCard({
  title,
  value,
  total,
  stats,
  onOpen,
}: {
  title: string
  value: number
  total: number
  stats: { label: string; value: string }[]
  onOpen: () => void
}) {
  const share = total > 0 ? (value / total) * 100 : 0
  return (
    <div className="flex flex-col rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-4">
      <div className="flex items-start justify-between">
        <p className="text-sm font-semibold">{title}</p>
        <button type="button" onClick={onOpen} className="text-xs text-[var(--color-accent)] hover:underline">
          Modelar ›
        </button>
      </div>
      <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(value)}</p>
      <p className="text-xs text-[var(--color-text-muted)]">{formatNumber(share, 0)}% do custo direto</p>
      <div className="mt-3 border-t border-[var(--color-border)] pt-2">
        {stats.map((s) => (
          <div key={s.label} className="flex justify-between gap-2 py-0.5 text-xs">
            <span className="text-[var(--color-text-muted)]">{s.label}</span>
            <span className="text-right tabular-nums">{s.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function ServicesList({ packages }: { packages: PackageGroup[] }) {
  const catalog = useEditorStore((s) => pricingFor(s.budget))
  const [collapsed, setCollapsed] = useState<string[]>([])
  const toggle = (key: string) =>
    setCollapsed((c) => (c.includes(key) ? c.filter((x) => x !== key) : [...c, key]))

  return (
    <div className="flex flex-col gap-6">
      <p className="-mt-2 text-xs text-[var(--color-text-muted)]">
        Clique em um serviço para abrir os insumos. Para ajustar preços, use a aba Insumos.
      </p>
      {packages.map((p) => (
        <section key={p.pkg}>
          <div className="mb-3 flex items-baseline justify-between border-b-2 border-[var(--color-text)] pb-1">
            <h3 className="text-base font-bold">{p.label}</h3>
            <span className="text-base font-bold tabular-nums">{formatCurrency(p.subtotal)}</span>
          </div>
          <div className="flex flex-col gap-4">
            {p.categories.map((g) => {
              const key = `${p.pkg}|${g.category}`
              const isCollapsed = collapsed.includes(key)
              return (
                <div key={key}>
                  <button
                    type="button"
                    onClick={() => toggle(key)}
                    className="mb-2 flex w-full items-center justify-between text-left"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                      {isCollapsed ? '▸' : '▾'} {g.label} · {g.items.length} serviço(s)
                    </span>
                    <span className="text-sm font-semibold tabular-nums">{formatCurrency(g.subtotal)}</span>
                  </button>
                  {!isCollapsed && (
                    <div className="grid gap-2 lg:grid-cols-2">
                      {g.items.map((item) => (
                        <CompositionRow key={item.code} item={item} catalog={catalog} />
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

function InsumosTable({ lines }: { lines: QuantityLineItem[] }) {
  const catalog = useEditorStore((s) => pricingFor(s.budget))
  const setPriceOverride = useEditorStore((s) => s.setPriceOverride)
  const [filter, setFilter] = useState<InsumoType | 'todos'>('todos')
  const [editing, setEditing] = useState<string | null>(null)
  const all = useMemo(() => aggregateInsumos(lines, catalog), [lines, catalog])
  const list = filter === 'todos' ? all : all.filter((t) => t.insumo.type === filter)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(['todos', 'material', 'mao_de_obra', 'equipamento'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilter(t)}
            className={`rounded-full border px-3 py-1 transition ${
              filter === t
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {t === 'todos' ? 'Todos' : INSUMO_TYPE_LABELS[t]}
          </button>
        ))}
        <span className="ml-auto text-[var(--color-text-muted)]">
          Ordenado pelo peso no custo (curva ABC) · clique no preço para ajustar
        </span>
      </div>

      <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-[var(--color-border)] text-left text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
              <th className="px-3 py-2 font-medium">ABC</th>
              <th className="px-3 py-2 font-medium">Insumo</th>
              <th className="px-3 py-2 text-right font-medium">Quantidade</th>
              <th className="px-3 py-2 text-right font-medium">Preço</th>
              <th className="px-3 py-2 text-right font-medium">Total</th>
              <th className="px-3 py-2 text-right font-medium">%</th>
            </tr>
          </thead>
          <tbody>
            {list.map((t) => {
              const abc = t.cumulative - t.share < 0.8 ? 'A' : t.cumulative - t.share < 0.95 ? 'B' : 'C'
              return (
                <tr key={t.insumo.code} className="border-b border-[var(--color-border)] last:border-0">
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                        abc === 'A'
                          ? 'bg-red-50 text-red-700'
                          : abc === 'B'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {abc}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <p className="leading-snug">{t.insumo.description}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                      {t.insumo.code} <InsumoTypeChip type={t.insumo.type} />
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {formatNumber(t.quantity)} {t.insumo.unit}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {editing === t.insumo.code ? (
                      <span className="inline-flex items-center gap-1" onBlur={() => setEditing(null)}>
                        R$
                        <NumberField
                          value={t.insumo.price}
                          min={0}
                          step={0.1}
                          autoFocus
                          ariaLabel={`Preço ${t.insumo.description}`}
                          className="w-20 rounded-[var(--radius-sm)] border border-[var(--color-accent)] px-1.5 py-0.5 text-right text-sm tabular-nums outline-none"
                          onCommit={(n) => setPriceOverride(t.insumo.code, n)}
                        />
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5">
                        {t.insumo.overridden && (
                          <button
                            type="button"
                            title={`Voltar ao preço do catálogo (${formatCurrency(t.insumo.basePrice)})`}
                            onClick={() => setPriceOverride(t.insumo.code, null)}
                            className="rounded bg-amber-50 px-1 text-[10px] font-medium text-amber-700 hover:bg-amber-100"
                          >
                            editado ↺
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditing(t.insumo.code)}
                          className="underline decoration-dotted underline-offset-2 hover:text-[var(--color-accent)]"
                        >
                          {formatCurrency(t.insumo.price)}/{t.insumo.unit}
                        </button>
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums">
                    {formatCurrency(t.total)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-[var(--color-text-muted)]">
                    {formatNumber(t.share * 100, 1)}%
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
