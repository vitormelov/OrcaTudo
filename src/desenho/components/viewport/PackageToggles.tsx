import { useEditorStore } from '@/store/editorStore'
import type { PackageId } from '@/types'

const PACKAGES: { id: PackageId; label: string; dot: string }[] = [
  { id: 'terreno', label: 'Canteiro', dot: 'bg-lime-500' },
  { id: 'terraplenagem', label: 'Terraplenagem', dot: 'bg-amber-700' },
  { id: 'estrutural', label: 'Estrutural', dot: 'bg-slate-500' },
  { id: 'arquitetura', label: 'Arquitetura', dot: 'bg-sky-500' },
  { id: 'instalacoes', label: 'Instalações', dot: 'bg-orange-500' },
]

/** Completo: one switch per package; off = not drawn, not clickable, no snaps. */
export function PackageToggles() {
  const active = useEditorStore((s) => s.activePackage)
  const hidden = useEditorStore((s) => s.hiddenPackages)
  const toggle = useEditorStore((s) => s.togglePackageHidden)
  if (active !== 'completo') return null
  return (
    <div className="absolute right-[132px] top-16 z-20 flex max-w-[calc(100%-384px)] flex-wrap items-center justify-end gap-1 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white/95 p-1 shadow-[var(--shadow-md)] backdrop-blur">
      <span className="px-1.5 text-[11px] font-medium text-[var(--color-text-muted)]">Pacotes</span>
      {PACKAGES.map((p) => {
        const on = !hidden.includes(p.id)
        return (
          <button
            key={p.id}
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => toggle(p.id)}
            title={on ? `Desligar ${p.label} (some da vista)` : `Ligar ${p.label}`}
            className={`flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium transition ${
              on ? 'bg-[var(--color-bg)] text-[var(--color-text)]' : 'text-[var(--color-text-muted)] line-through opacity-60 hover:opacity-100'
            }`}
          >
            <span className={`relative inline-flex h-3.5 w-6 shrink-0 rounded-full transition ${on ? 'bg-[var(--color-accent)]' : 'bg-slate-300'}`}>
              <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-all ${on ? 'left-3' : 'left-0.5'}`} />
            </span>
            <span className={`h-2 w-2 rounded-full ${p.dot}`} />
            {p.label}
          </button>
        )
      })}
    </div>
  )
}
