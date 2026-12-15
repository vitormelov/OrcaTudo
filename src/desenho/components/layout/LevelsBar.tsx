import { useState, type ReactNode } from 'react'
import { useEditorStore } from '@/store/editorStore'
import { defaultLevelName, MAX_LEVELS } from '@/utils/levels'
import { formatNumber } from '@/utils/format'
import { NumberField } from '@/components/ui/fields'
import { UnderlayImportButton } from '@/components/layout/UnderlayImport'

const smallInput =
  'mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1 text-xs outline-none focus:border-[var(--color-accent)]'

/** Collapsible branch of the browser tree. */
function Branch({ title, children, defaultOpen = true }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-1 px-2 py-1 text-left text-[11px] font-semibold text-[var(--color-text)] hover:bg-[var(--color-bg)]"
      >
        <span className={`inline-block w-3 text-[9px] text-[var(--color-text-muted)] transition ${open ? 'rotate-90' : ''}`}>▶</span>
        {title}
      </button>
      {open && <ul className="pb-1">{children}</ul>}
    </li>
  )
}

function Leaf({
  label,
  sub,
  active,
  icon,
  onClick,
  onDoubleClick,
  title,
}: {
  label: ReactNode
  sub?: string
  active: boolean
  icon: string
  onClick: () => void
  onDoubleClick?: () => void
  title?: string
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        title={title}
        className={`flex w-full items-center gap-1.5 py-1 pl-7 pr-2 text-left transition ${
          active ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : 'text-[var(--color-text)] hover:bg-[var(--color-bg)]'
        }`}
      >
        <span className="w-3 text-center text-[10px] opacity-70">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{label}</span>
        {sub && <span className="text-[10px] tabular-nums text-[var(--color-text-muted)]">{sub}</span>}
      </button>
    </li>
  )
}

/**
 * New level: its name and whether it goes on top or below the térreo (subsolo). A name
 * starting with "-" (e.g. "-1" or "-1 Garagem") also means below the térreo.
 */
function NewLevelForm({ onCreate, onCancel }: { onCreate: (name: string, below: boolean) => void; onCancel: () => void }) {
  const levels = useEditorStore((s) => s.levels)
  const [name, setName] = useState('')
  const [below, setBelow] = useState(false)
  const minus = name.trim().startsWith('-')
  const down = below || minus
  const edge = down ? Math.min(...levels.map((l) => l.index)) - 1 : Math.max(...levels.map((l) => l.index)) + 1
  const submit = () => onCreate(name.trim() || defaultLevelName(edge), down)
  return (
    <div className="space-y-1.5 border-t border-[var(--color-border)] p-2">
      <label className="block text-[10px] font-medium text-[var(--color-text-muted)]">
        Nome do pavimento
        <input
          autoFocus
          value={name}
          placeholder={defaultLevelName(edge)}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') submit()
            if (e.key === 'Escape') onCancel()
          }}
          className={smallInput}
        />
      </label>
      <div className="flex gap-1 text-[11px]">
        {[false, true].map((b) => (
          <button
            key={String(b)}
            type="button"
            onClick={() => setBelow(b)}
            className={`flex-1 rounded border px-1 py-1 ${down === b ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : 'border-[var(--color-border)] text-[var(--color-text-muted)]'}`}
          >
            {b ? '↓ Abaixo do térreo' : '↑ Acima'}
          </button>
        ))}
      </div>
      {minus && <p className="text-[10px] text-[var(--color-text-muted)]">Nome com "−": vai abaixo do térreo (subsolo).</p>}
      <div className="flex gap-1">
        <button type="button" onClick={submit} className="flex-1 rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-2 py-1.5 text-[11px] font-semibold text-white">
          Criar
        </button>
        <button type="button" onClick={onCancel} className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1.5 text-[11px] text-[var(--color-text-muted)]">
          Cancelar
        </button>
      </div>
    </div>
  )
}

/**
 * Navegador de projeto (like Revit's Project Browser): floor plans per level, the 3D view
 * and the levels themselves. A floor plan opens that level seen straight from above.
 */
export function LevelsBar() {
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const viewMode = useEditorStore((s) => s.viewMode)
  const setActiveLevelId = useEditorStore((s) => s.setActiveLevelId)
  const requestCamera = useEditorStore((s) => s.requestCamera)
  const sectionDir = useEditorStore((s) => s.sectionDir)
  const openSection = useEditorStore((s) => s.openSection)
  const addPavement = useEditorStore((s) => s.addPavement)
  const removeTopPavement = useEditorStore((s) => s.removeTopPavement)
  const updateLevel = useEditorStore((s) => s.updateLevel)
  const [collapsed, setCollapsed] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const underlays = useEditorStore((s) => s.underlays)
  const selectedUnderlayId = useEditorStore((s) => s.selectedUnderlayId)
  const selectUnderlay = useEditorStore((s) => s.selectUnderlay)
  const updateUnderlay = useEditorStore((s) => s.updateUnderlay)

  const sorted = [...levels].sort((a, b) => b.index - a.index)
  const active = levels.find((l) => l.id === activeLevelId)
  const removable = !!active && active.index !== 0 && (active.id === sorted[0]?.id || active.id === sorted[sorted.length - 1]?.id)

  const openPlan = (id: string) => {
    setActiveLevelId(id)
    requestCamera('top')
  }

  const nameOf = (id: string, name: string) =>
    renaming === id ? (
      <input
        autoFocus
        defaultValue={name}
        onClick={(e) => e.stopPropagation()}
        onBlur={(e) => {
          const v = e.currentTarget.value.trim()
          if (v) updateLevel(id, { name: v })
          setRenaming(null)
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setRenaming(null)
        }}
        className="w-full rounded border border-[var(--color-accent)] px-1 text-xs text-[var(--color-text)] outline-none"
      />
    ) : (
      name
    )

  return (
    <div className="pointer-events-auto absolute left-4 top-4 z-20 flex max-h-[min(75vh,520px)] w-[220px] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white/95 shadow-[var(--shadow-md)] backdrop-blur">
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        className="flex items-center justify-between border-b border-[var(--color-border)] px-3 py-2 text-left"
        title={collapsed ? 'Abrir o navegador de projeto' : 'Recolher'}
      >
        <span>
          <span className="block text-xs font-semibold tracking-tight">Navegador de projeto</span>
          <span className="block text-[10px] text-[var(--color-text-muted)]">
            {viewMode === 'planta' ? `Planta: ${active?.name ?? '—'}` : viewMode === 'corte' ? `Corte ${sectionDir}` : 'Vista 3D'} · ativo: {active?.name ?? '—'}
          </span>
        </span>
        <span className="text-[10px] text-[var(--color-text-muted)]">{collapsed ? '▼' : '▲'}</span>
      </button>

      {!collapsed && (
        <>
          <ul className="min-h-0 flex-1 overflow-y-auto py-1">
            <Branch title="Plantas de piso">
              {sorted.map((level) => (
                <Leaf
                  key={level.id}
                  icon="▦"
                  label={level.name}
                  active={viewMode === 'planta' && level.id === activeLevelId}
                  onClick={() => openPlan(level.id)}
                  title="Abrir a planta baixa deste pavimento"
                />
              ))}
            </Branch>
            <Branch title="Vistas 3D">
              <Leaf icon="◈" label="3D" active={viewMode === '3d'} onClick={() => requestCamera('iso')} title="Vista 3D de todo o projeto" />
            </Branch>
            <Branch title="Cortes">
              <Leaf
                icon="⊟"
                label="Corte A (frente)"
                active={viewMode === 'corte' && sectionDir === 'A'}
                onClick={() => openSection('A')}
                title="Corte de frente: o modelo cortado ao meio, com a linha e a cota de cada pavimento"
              />
              <Leaf
                icon="⊟"
                label="Corte B (lateral)"
                active={viewMode === 'corte' && sectionDir === 'B'}
                onClick={() => openSection('B')}
                title="Corte de lado: o modelo cortado ao meio, com a linha e a cota de cada pavimento"
              />
            </Branch>
            <Branch title="Bases (PDF)">
              {underlays.map((u) => (
                <li key={u.id} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      selectUnderlay(u.id)
                      if (u.levelId !== activeLevelId) setActiveLevelId(u.levelId)
                    }}
                    title={`${u.name} · ${levels.find((l) => l.id === u.levelId)?.name ?? ''}`}
                    className={`flex min-w-0 flex-1 items-center gap-1.5 py-1 pl-7 pr-1 text-left ${
                      u.id === selectedUnderlayId ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : 'hover:bg-[var(--color-bg)]'
                    } ${u.visible ? '' : 'opacity-50'}`}
                  >
                    <span className="w-3 text-center text-[10px] opacity-70">▤</span>
                    <span className="truncate text-xs font-medium">{u.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateUnderlay(u.id, { visible: !u.visible })}
                    title={u.visible ? 'Ocultar' : 'Mostrar'}
                    className="px-2 text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-accent)]"
                  >
                    {u.visible ? '👁' : '—'}
                  </button>
                </li>
              ))}
              <UnderlayImportButton />
            </Branch>
            <Branch title="Pavimentos (níveis)">
              {sorted.map((level) => (
                <Leaf
                  key={level.id}
                  icon="⊼"
                  label={nameOf(level.id, level.name)}
                  sub={`${level.elevation >= 0 ? '+' : ''}${formatNumber(level.elevation)}`}
                  active={level.id === activeLevelId}
                  onClick={() => setActiveLevelId(level.id)}
                  onDoubleClick={() => setRenaming(level.id)}
                  title="Clique: trabalhar neste pavimento · Duplo clique: renomear"
                />
              ))}
            </Branch>
          </ul>

          {active && (
            <div className="space-y-2 border-t border-[var(--color-border)] px-3 py-2">
              <p className="text-[10px] text-[var(--color-text-muted)]">
                <span className="font-semibold text-[var(--color-text)]">{active.name}</span> · elev. {formatNumber(active.elevation)} m
              </p>
              <label className="block text-[10px] font-medium text-[var(--color-text-muted)]">
                Altura do pavimento (m)
                <NumberField
                  min={2.4}
                  max={6}
                  step={0.05}
                  value={active.height}
                  onCommit={(height) => updateLevel(active.id, { height })}
                  className={smallInput}
                />
              </label>
              {active.index === 0 && (
                <label className="block text-[10px] font-medium text-[var(--color-text-muted)]">
                  Elevação do térreo (m)
                  <NumberField
                    min={-10}
                    max={10}
                    step={0.05}
                    value={active.elevation}
                    onCommit={(elevation) => updateLevel(active.id, { elevation })}
                    className={smallInput}
                  />
                </label>
              )}
            </div>
          )}

          {creating ? (
            <NewLevelForm
              onCancel={() => setCreating(false)}
              onCreate={(name, below) => {
                if (addPavement({ name, below })) setCreating(false)
              }}
            />
          ) : (
            <div className="flex gap-1 border-t border-[var(--color-border)] p-2">
              <button
                type="button"
                disabled={levels.length >= MAX_LEVELS}
                onClick={() => setCreating(true)}
                className="flex-1 rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-2 py-1.5 text-[11px] font-semibold text-white disabled:opacity-40"
              >
                + Pavimento
              </button>
              <button
                type="button"
                disabled={!removable}
                onClick={() => active && removeTopPavement(active.id)}
                className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1.5 text-[11px] font-medium text-[var(--color-text-muted)] disabled:opacity-40"
                title="Remover o pavimento ativo (só o mais alto ou o subsolo mais baixo; o térreo fica)"
              >
                −
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
