import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Toolbar } from '@/components/layout/Toolbar'
import { SidePanel } from '@/components/layout/SidePanel'
import { Viewport } from '@/components/viewport/Viewport'
import { useEditorStore } from '@/store/editorStore'
import { useEditorShortcuts } from '@/hooks/useEditorShortcuts'
import { useDimInputKeys } from '@/modules/dimInput'
import { formatCurrency } from '@/utils/format'
import { BudgetView } from '@/components/budget/BudgetView'
import { AplicarNaEap } from '@/components/layout/AplicarNaEap'
import { WallBuilder } from '@/components/wall/WallBuilder'
import { FloorBuilder } from '@/components/floor/FloorBuilder'
import { ElementEditor } from '@/components/edit/ElementEditor'
import type { WorkspaceId } from '@/types'

const WORKSPACES: { id: WorkspaceId; label: string; dot: string }[] = [
  { id: 'terreno', label: 'Canteiro', dot: 'bg-lime-500' },
  { id: 'terraplenagem', label: 'Terraplenagem', dot: 'bg-amber-700' },
  { id: 'estrutural', label: 'Estrutural', dot: 'bg-slate-500' },
  { id: 'arquitetura', label: 'Arquitetura', dot: 'bg-sky-500' },
  { id: 'instalacoes', label: 'Instalações', dot: 'bg-orange-500' },
  { id: 'completo', label: 'Completo', dot: 'bg-gradient-to-br from-lime-500 via-amber-600 to-slate-500' },
  { id: 'orcamento', label: 'Orçamento', dot: 'bg-emerald-500' },
]

/** Open issues found by the assistant; one click shows them in the Orçamento workspace. */
function AlertsChip() {
  const alerts = useEditorStore((s) => s.summary.alerts)
  const setActivePackage = useEditorStore((s) => s.setActivePackage)
  const setBudgetTab = useEditorStore((s) => s.setBudgetTab)
  if (alerts.length === 0) return null
  const warn = alerts.some((a) => a.severity === 'warn')
  return (
    <button
      type="button"
      onClick={() => {
        setActivePackage('orcamento')
        setBudgetTab('assistente')
      }}
      title={alerts.map((a) => a.text).join('\n')}
      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition hover:brightness-95 ${
        warn ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-sky-200 bg-sky-50 text-sky-800'
      }`}
    >
      {warn ? '⚠' : 'ℹ'} {alerts.length} pendência{alerts.length > 1 ? 's' : ''}
    </button>
  )
}

/** Package switcher: modeling disciplines plus the budget workspace. */
function PackageTabs() {
  const active = useEditorStore((s) => s.activePackage)
  const setActivePackage = useEditorStore((s) => s.setActivePackage)
  const total = useEditorStore((s) => s.summary.estimatedTotal)
  return (
    <nav className="flex items-center gap-0.5 rounded-[var(--radius-md)] bg-[var(--color-bg)] p-0.5" aria-label="Pacotes">
      {WORKSPACES.map((w) => (
        <button
          key={w.id}
          type="button"
          onClick={() => setActivePackage(w.id)}
          aria-pressed={active === w.id}
          className={`flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1 text-sm font-medium transition ${
            active === w.id
              ? 'bg-white text-[var(--color-text)] shadow-[var(--shadow-sm)]'
              : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${w.dot}`} />
          {w.label}
          {w.id === 'orcamento' && (
            <span className="hidden text-xs tabular-nums text-[var(--color-accent)] lg:inline">
              {formatCurrency(total)}
            </span>
          )}
        </button>
      ))}
    </nav>
  )
}

export function AppShell() {
  useDimInputKeys()
  useEditorShortcuts()
  const project = useEditorStore((s) => s.project)
  const undo = useEditorStore((s) => s.undo)
  const redo = useEditorStore((s) => s.redo)
  const total = useEditorStore((s) => s.summary.estimatedTotal)
  // On narrow screens start with the panel closed so the 3D view keeps its space.
  const activePackage = useEditorStore((s) => s.activePackage)
  const inBudget = activePackage === 'orcamento'
  const [panelOpen, setPanelOpen] = useState(() => window.innerWidth >= 1000)

  return (
    <div className="flex h-full flex-col bg-[var(--color-bg)]">
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to={project ? `/orcamentos/${project.meta.id}/eap` : '/orcamentos'}
            className="shrink-0 whitespace-nowrap text-sm text-[var(--color-text-muted)] no-underline transition hover:text-[var(--color-text)]"
          >
            ← EAP
          </Link>
          <div className="h-4 w-px bg-[var(--color-border)]" />
          {/* The name is the orçamento's: change it in the Orça Obra */}
          <span className="max-w-60 truncate px-2 py-1 text-sm font-semibold tracking-tight" title={project?.meta.name}>
            {project?.meta.name ?? 'Desenho'}
          </span>
          <div className="h-4 w-px bg-[var(--color-border)]" />
          <button
            type="button"
            onClick={undo}
            title="Desfazer (Ctrl+Z)"
            className="rounded-[var(--radius-sm)] px-2 py-1 text-sm text-[var(--color-text-muted)] transition hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]"
          >
            ↶
          </button>
          <button
            type="button"
            onClick={redo}
            title="Refazer (Ctrl+Y)"
            className="rounded-[var(--radius-sm)] px-2 py-1 text-sm text-[var(--color-text-muted)] transition hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]"
          >
            ↷
          </button>
        </div>
        {/* On narrow screens the package tabs scroll instead of covering "← EAP" */}
        <div className="flex min-w-0 items-center gap-2 overflow-x-auto [scrollbar-width:none]">
          <PackageTabs />
          <AlertsChip />
        </div>
        <AplicarNaEap />
        <div className={`flex shrink-0 items-center gap-3 ${inBudget ? 'invisible' : ''}`}>
          <span className="hidden font-[family-name:var(--font-display)] text-sm font-semibold tracking-tight xl:inline">
            Desenho
          </span>
          <button
            type="button"
            onClick={() => setPanelOpen((o) => !o)}
            title={panelOpen ? 'Recolher painel' : 'Mostrar características e custo'}
            className={`rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium tabular-nums transition ${
              panelOpen
                ? 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                : 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
            }`}
          >
            {panelOpen ? 'Recolher painel ›' : `‹ ${formatCurrency(total)}`}
          </button>
        </div>
      </header>
      {/* The 3D editor stays mounted (camera, drafts) while the budget is open. */}
      <div className={`min-h-0 flex-1 ${inBudget ? 'hidden' : 'flex'}`}>
        <Toolbar />
        <main className="min-w-0 flex-1">
          <Viewport />
        </main>
        {panelOpen && <SidePanel />}
      </div>
      <WallBuilder />
      <FloorBuilder />
      <ElementEditor />
      {inBudget && (
        <main className="min-h-0 flex-1">
          <BudgetView />
        </main>
      )}
    </div>
  )
}
