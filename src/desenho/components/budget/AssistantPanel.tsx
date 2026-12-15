import { useMemo } from 'react'
import { PACKAGE_LABELS } from '@/data/costCatalog'
import { registry } from '@/engine/registry'
import { useEditorStore } from '@/store/editorStore'
import type { ModelAlert, PackageId, RuleResult } from '@/types'
import { formatCurrency } from '@/utils/format'

const PKG_ORDER: PackageId[] = ['terreno', 'terraplenagem', 'estrutural', 'arquitetura', 'instalacoes']

/**
 * What the program deduced from the model: every budget rule with its reason, cost and an
 * on/off switch, plus the model's open issues (pilar sem sapata, construção fora do terreno…).
 */
export function AssistantPanel() {
  const rules = useEditorStore((s) => s.summary.rules)
  const alerts = useEditorStore((s) => s.summary.alerts)
  const toggleRule = useEditorStore((s) => s.toggleRule)

  const byPkg = useMemo(
    () => PKG_ORDER.map((pkg) => ({ pkg, rules: rules.filter((r) => r.pkg === pkg) })).filter((g) => g.rules.length > 0),
    [rules],
  )
  const deducedTotal = rules.filter((r) => r.enabled).reduce((a, r) => a + r.total, 0)
  const active = rules.filter((r) => r.lines > 0 && r.enabled)

  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-[var(--radius-lg)] border border-violet-200 bg-violet-50/60 px-4 py-3 text-sm leading-relaxed">
        <p className="font-semibold text-violet-900">O programa lê o modelo e inclui o que a obra exige</p>
        <p className="mt-1 text-violet-900/80">
          Você desenha os elementos; o assistente deduz os serviços que eles pedem — escavação das
          sapatas, escoras da laje, tapume do terreno… {active.length > 0 && (
            <>
              Agora são <b>{active.length} deduções</b> somando <b>{formatCurrency(deducedTotal)}</b> do
              custo direto.
            </>
          )}
        </p>
      </div>

      {alerts.length > 0 && <AlertList alerts={alerts} />}

      {byPkg.map(({ pkg, rules: list }) => (
        <section key={pkg}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            {PACKAGE_LABELS[pkg]}
          </h3>
          <div className="grid gap-2 lg:grid-cols-2">
            {list.map((r) => (
              <RuleCard key={r.id} rule={r} onToggle={() => toggleRule(r.id)} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function RuleCard({ rule, onToggle }: { rule: RuleResult; onToggle: () => void }) {
  const applies = rule.lines > 0
  return (
    <div
      className={`flex gap-3 rounded-[var(--radius-md)] border px-3 py-2.5 ${
        applies && rule.enabled
          ? 'border-[var(--color-border)] bg-white'
          : 'border-dashed border-[var(--color-border)] bg-[var(--color-bg)]'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className={`text-sm font-semibold ${applies && rule.enabled ? '' : 'text-[var(--color-text-muted)]'}`}>
            {rule.title}
          </p>
          {applies && (
            <span
              className={`shrink-0 text-sm tabular-nums ${
                rule.enabled ? 'font-semibold' : 'text-[var(--color-text-muted)] line-through'
              }`}
            >
              {formatCurrency(rule.total)}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs leading-snug text-[var(--color-text-muted)]">{rule.why}</p>
        <p className="mt-1 text-[11px] font-medium">
          {!applies ? (
            <span className="text-[var(--color-text-muted)]">{rule.trigger}</span>
          ) : rule.enabled ? (
            <span className="text-violet-700">Incluído · {rule.lines} item(ns) no orçamento</span>
          ) : (
            <span className="text-amber-700">Desligado por você — não entra no orçamento</span>
          )}
        </p>
      </div>
      <label
        className="flex shrink-0 cursor-pointer items-start pt-0.5"
        title={rule.enabled ? 'Desligar esta dedução' : 'Ligar esta dedução'}
      >
        <input type="checkbox" checked={rule.enabled} onChange={onToggle} className="peer sr-only" />
        <span className="relative h-5 w-9 rounded-full bg-slate-300 transition peer-checked:bg-violet-600 peer-focus-visible:ring-2 peer-focus-visible:ring-violet-300 after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
      </label>
    </div>
  )
}

/** Clicking an issue jumps to its package and selects the element. */
export function AlertList({ alerts, compact = false }: { alerts: ModelAlert[]; compact?: boolean }) {
  const setActivePackage = useEditorStore((s) => s.setActivePackage)
  const selectOne = useEditorStore((s) => s.selectOne)
  const elements = useEditorStore((s) => s.elements)

  const go = (a: ModelAlert) => {
    const el = a.elementId ? elements.find((e) => e.id === a.elementId) : undefined
    const pkg = a.pkg ?? (el ? registry.get(el.type)?.package : undefined)
    if (pkg) setActivePackage(pkg)
    if (el) selectOne(el.id)
  }

  return (
    <section>
      {!compact && (
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
          Pendências do modelo ({alerts.length})
        </h3>
      )}
      <ul className="flex flex-col gap-1.5">
        {alerts.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              onClick={() => go(a)}
              className={`flex w-full items-start gap-2 rounded-[var(--radius-md)] border px-3 py-2 text-left text-sm transition hover:brightness-95 ${
                a.severity === 'warn'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-sky-200 bg-sky-50 text-sky-900'
              }`}
            >
              <span className="mt-px shrink-0">{a.severity === 'warn' ? '⚠' : 'ℹ'}</span>
              <span className="flex-1 leading-snug">{a.text}</span>
              <span className="shrink-0 text-xs opacity-70">ir ›</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
