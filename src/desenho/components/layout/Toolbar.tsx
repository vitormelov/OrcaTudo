import { useCallback, useEffect, useRef, useState } from 'react'
import { useEditorStore, type FootingPreset } from '@/store/editorStore'
import { ToolIcon } from '@/components/ui/ToolIcon'
import { tryCreateCeilingFromSelection } from '@/modules'
import { EDIT_SHORTCUTS, EDIT_TOOLS, hasEditTool, rememberGroupTool, TOOLS_BY_PACKAGE, type ToolEntry } from '@/components/layout/tools'
import { activateTool } from '@/components/layout/activateTool'
import { WallFlyout } from '@/components/wall/WallFlyout'
import { useWallTypes } from '@/modules/wall/wallTypes'
import { FloorFlyout } from '@/components/floor/FloorFlyout'
import { useFloorTypes } from '@/modules/floor/floorTypes'
import { FOOTING_PRESETS } from '@/modules/structure/footing'

/** Tools that open a flyout to pick a variant before placing */
const FLYOUT_TOOLS = new Set(['footing.place', 'wall.draw', 'floor.draw'])

export function Toolbar() {
  const activeToolId = useEditorStore((s) => s.activeToolId)
  const setActiveTool = useEditorStore((s) => s.setActiveTool)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const elements = useEditorStore((s) => s.elements)
  const activePackage = useEditorStore((s) => s.activePackage)
  const footingPreset = useEditorStore((s) => s.footingPreset)
  const wallTypeName = useWallTypes((s) => s.types.find((t) => t.id === s.activeId)?.name)
  const floorTypeName = useFloorTypes((s) => s.types.find((t) => t.id === s.activeId)?.name)
  const [flyout, setFlyout] = useState<{ toolId: string; top: number; left: number } | null>(null)
  const closeFlyout = useCallback(() => setFlyout(null), [])
  if (activePackage === 'orcamento') return null
  const tools = TOOLS_BY_PACKAGE[activePackage]

  const selectedFloor = activePackage === 'arquitetura' && elements.find(
    (e) => selectedIds.includes(e.id) && e.type === 'floor',
  )
  const presetLabels: Record<string, string> = {
    'footing.place': FOOTING_PRESETS.find((p) => p.type === footingPreset.type)?.label ?? '',
    'wall.draw': wallTypeName ?? '',
    'floor.draw': floorTypeName ?? '',
  }

  return (
    <aside className="flex h-full w-[76px] shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)]">
      {/* Editing tools: apart from the drawing ones and always in view. */}
      <div role="group" aria-label="Editar" className="grid shrink-0 grid-cols-2 gap-1 border-b border-[var(--color-border)] px-1.5 py-2">
        {EDIT_TOOLS.map((tool) => {
          const enabled = hasEditTool(activePackage, tool.id)
          const active = activeToolId === tool.id
          return (
            <button
              key={tool.id}
              type="button"
              disabled={!enabled}
              onClick={() => activateTool(tool.id)}
              aria-label={tool.label}
              aria-pressed={active}
              title={enabled ? `${tool.label} (${EDIT_SHORTCUTS[tool.id]})` : `${tool.label}: não se usa neste pacote`}
              className={`flex h-8 items-center justify-center ${tool.id === 'edit' ? 'col-span-2' : ''} rounded-[var(--radius-sm)] transition-all duration-[var(--transition)] disabled:opacity-30 ${
                active
                  ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--color-text-muted)] enabled:hover:bg-[var(--color-bg)] enabled:hover:text-[var(--color-text)]'
              }`}
            >
              <ToolIcon name={tool.icon} />
              {tool.id === 'edit' && <span className="text-[11px] font-medium">Editar</span>}
            </button>
          )
        })}
      </div>

      <div role="group" aria-label="Desenhar" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1.5 py-2">
      {tools.map((tool, i) => {
        if (tool.children) {
          const current = tool.children.find((c) => c.id === activeToolId)
          return (
            <button
              key={tool.id}
              type="button"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setFlyout((f) => (f?.toolId === tool.id ? null : { toolId: tool.id, top: r.top, left: r.right + 6 }))
              }}
              className={`group relative flex flex-col items-center gap-0.5 rounded-[var(--radius-md)] px-1 py-2 transition-all duration-[var(--transition)] ${
                current
                  ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] shadow-[var(--shadow-sm)]'
                  : 'text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
              }`}
              title={`${tool.label} (${i + 1}) — ${tool.children.map((c) => c.label).join(', ')}`}
              aria-haspopup="menu"
            >
              <span className="absolute right-1 top-1 text-[9px] font-medium tabular-nums opacity-50">{i + 1}</span>
              <span className="absolute bottom-1 right-1 text-[8px] opacity-60">▸</span>
              <ToolIcon name={(current ?? tool).icon} />
              <span className="text-[11px] font-medium tracking-tight">{tool.label}</span>
              {current && <span className="max-w-full truncate text-[9px] leading-tight opacity-80">{current.label}</span>}
            </button>
          )
        }
        const active = activeToolId === tool.id
        const hasFlyout = FLYOUT_TOOLS.has(tool.id)
        return (
          <button
            key={tool.id}
            type="button"
            onClick={(e) => {
              if (tool.id === 'ceiling.create' && selectedFloor) {
                tryCreateCeilingFromSelection()
                return
              }
              if (hasFlyout) {
                const r = e.currentTarget.getBoundingClientRect()
                setFlyout((f) => (f?.toolId === tool.id ? null : { toolId: tool.id, top: r.top, left: r.right + 6 }))
                // Parede, piso: ready to draw right away; the menu only changes which one.
                if (tool.id !== 'footing.place') activateTool(tool.id)
                return
              }
              activateTool(tool.id)
            }}
            className={`group relative flex flex-col items-center gap-0.5 rounded-[var(--radius-md)] px-1 py-2 transition-all duration-[var(--transition)] ${
              active
                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'
            }`}
            title={hasFlyout ? `${tool.label} (${i + 1}) — escolher o tipo` : `${tool.label} (${i + 1})`}
            aria-haspopup={hasFlyout ? 'menu' : undefined}
          >
            <span className="absolute right-1 top-1 text-[9px] font-medium tabular-nums opacity-50">
              {i + 1}
            </span>
            {hasFlyout && <span className="absolute bottom-1 right-1 text-[8px] opacity-60">▸</span>}
            <ToolIcon name={tool.icon} />
            <span className="text-[11px] font-medium tracking-tight">{tool.label}</span>
            {hasFlyout && active && (
              <span className="max-w-full truncate text-[9px] leading-tight opacity-80">{presetLabels[tool.id]}</span>
            )}
          </button>
        )
      })}

      {selectedFloor && (
        <button
          type="button"
          onClick={() => tryCreateCeilingFromSelection()}
          className="mt-auto rounded-[var(--radius-md)] bg-[var(--color-accent)] px-1 py-2.5 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
        >
          Criar forro
        </button>
      )}
      </div>

      {(() => {
        const group = tools.find((t) => t.id === flyout?.toolId && t.children)
        return (
          group &&
          flyout && (
            <GroupFlyout
              group={group}
              top={flyout.top}
              left={flyout.left}
              activeToolId={activeToolId}
              onClose={() => setFlyout(null)}
              onPick={(id) => {
                rememberGroupTool(group, id)
                setActiveTool(id)
                setFlyout(null)
              }}
            />
          )
        )
      })()}

      {flyout?.toolId === 'wall.draw' && <WallFlyout top={flyout.top} left={flyout.left} onClose={closeFlyout} />}
      {flyout?.toolId === 'floor.draw' && <FloorFlyout top={flyout.top} left={flyout.left} onClose={closeFlyout} />}

      {flyout?.toolId === 'footing.place' && (
        <FootingFlyout
          top={flyout.top}
          left={flyout.left}
          onClose={() => setFlyout(null)}
          onPick={() => {
            setActiveTool('footing.place')
            setFlyout(null)
          }}
        />
      )}
    </aside>
  )
}

/** Menu of a tool group (Barracões, Centrais, Estacionamento…). */
function GroupFlyout({
  group,
  top,
  left,
  activeToolId,
  onClose,
  onPick,
}: {
  group: ToolEntry
  top: number
  left: number
  activeToolId: string
  onClose: () => void
  onPick: (id: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const t = setTimeout(() => window.addEventListener('mousedown', onDown))
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  return (
    <div
      ref={ref}
      role="menu"
      style={{ top, left }}
      className="fixed z-50 w-60 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-1.5 shadow-[var(--shadow-md)]"
    >
      <p className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
        {group.label}
      </p>
      {group.children!.map((c) => {
        const on = c.id === activeToolId
        return (
          <button
            key={c.id}
            type="button"
            role="menuitem"
            onClick={() => onPick(c.id)}
            className={`flex w-full items-center gap-2 rounded-[var(--radius-md)] px-2 py-1.5 text-left text-sm transition hover:bg-[var(--color-bg)] ${
              on ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : ''
            }`}
          >
            <ToolIcon name={c.icon} className={on ? '' : 'text-[var(--color-text-muted)]'} />
            <span className="min-w-0 flex-1 truncate">{c.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Foundation types and shapes, shown next to the Sapata button. */
function FootingFlyout({
  top,
  left,
  onClose,
  onPick,
}: {
  top: number
  left: number
  onClose: () => void
  onPick: () => void
}) {
  const preset = useEditorStore((s) => s.footingPreset)
  const setFootingPreset = useEditorStore((s) => s.setFootingPreset)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // Defer so the click that opened the flyout doesn't close it.
    const t = setTimeout(() => window.addEventListener('mousedown', onDown))
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div
      ref={ref}
      role="menu"
      style={{ top, left }}
      className="fixed z-50 w-64 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-2 shadow-[var(--shadow-md)]"
    >
      <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
        Formato
      </p>
      <div className="mb-2 grid grid-cols-2 gap-1 px-1">
        {(['retangular', 'triangular'] as const).map((shape) => (
          <button
            key={shape}
            type="button"
            onClick={() => setFootingPreset({ shape })}
            className={`flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border px-2 py-1.5 text-xs transition ${
              preset.shape === shape
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <ShapeIcon shape={shape} />
            {shape === 'retangular' ? 'Retangular' : 'Triangular'}
          </button>
        ))}
      </div>
      <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
        Tipo
      </p>
      {FOOTING_PRESETS.map((p) => (
        <button
          key={p.type}
          type="button"
          role="menuitem"
          onClick={() => {
            setFootingPreset({ type: p.type })
            onPick()
          }}
          className={`flex w-full items-center gap-3 rounded-[var(--radius-md)] px-2 py-2 text-left transition hover:bg-[var(--color-bg)] ${
            preset.type === p.type ? 'bg-[var(--color-accent-soft)]' : ''
          }`}
        >
          <PresetIcon type={p.type} />
          <span className="min-w-0">
            <span className="block text-sm font-medium">{p.label}</span>
            <span className="block text-[11px] text-[var(--color-text-muted)]">{p.hint}</span>
          </span>
        </button>
      ))}
      <p className="mt-1 border-t border-[var(--color-border)] px-2 pt-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
        Tudo pode ser trocado depois nas Características: chanfros, cálice, estacas…
      </p>
    </div>
  )
}

const svg = {
  width: 30,
  height: 30,
  viewBox: '0 0 30 30',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinejoin: 'round' as const,
  strokeLinecap: 'round' as const,
}

function PresetIcon({ type }: { type: FootingPreset['type'] }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-bg)] text-[var(--color-text-muted)]">
      {type === 'bloco' && (
        <svg {...svg}>
          <path d="M13 5h4v9h-4z" />
          <path d="M6 14h18v8H6z" />
        </svg>
      )}
      {type === 'calice' && (
        <svg {...svg}>
          <path d="M13.5 4h3v14h-3z" />
          <path d="M10 11h2.5v7M20 11h-2.5v7" />
          <path d="M6 18h18v6H6z" />
        </svg>
      )}
      {type === 'estacas' && (
        <svg {...svg}>
          <path d="M13 3h4v6h-4z" />
          <path d="M5 9h20v7H5z" />
          <path d="M9 16v11M21 16v11" strokeDasharray="2 2" />
        </svg>
      )}
      {type === 'sapata' && (
        <svg {...svg}>
          <path d="M13 4h4v8h-4z" />
          <path d="M5 20l6-8h8l6 8" />
          <path d="M5 20v4h20v-4" />
        </svg>
      )}
    </span>
  )
}

function ShapeIcon({ shape }: { shape: 'retangular' | 'triangular' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
      {shape === 'retangular' ? <rect x="2" y="3" width="10" height="8" /> : <path d="M2.5 11.5h9L7 3z" />}
    </svg>
  )
}
