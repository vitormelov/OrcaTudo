import { setUnderlayLocked } from '@/modules/underlay/tools'
import { useState } from 'react'
import { useEditorStore } from '@/store/editorStore'
import { defaultLevelName, MAX_LEVELS } from '@/utils/levels'
import { formatNumber } from '@/utils/format'
import { NumberField } from '@/components/ui/fields'
import { UnderlayImportButton } from '@/components/layout/UnderlayImport'
import { BarMenu } from '@/components/ui/Flyout'

const smallInput =
  'mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1 text-xs outline-none focus:border-[var(--color-accent)]'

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

/** Pavimento being worked on: choose, rename, set the height, add and remove. */
export function LevelsMenu() {
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const setActiveLevelId = useEditorStore((s) => s.setActiveLevelId)
  const requestCamera = useEditorStore((s) => s.requestCamera)
  const addPavement = useEditorStore((s) => s.addPavement)
  const removeTopPavement = useEditorStore((s) => s.removeTopPavement)
  const updateLevel = useEditorStore((s) => s.updateLevel)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const sorted = [...levels].sort((a, b) => b.index - a.index)
  const active = levels.find((l) => l.id === activeLevelId)
  const removable = !!active && active.index !== 0 && (active.id === sorted[0]?.id || active.id === sorted[sorted.length - 1]?.id)

  const choose = (id: string) => {
    setActiveLevelId(id)
    // In planta, the plan shown is the active level's.
    if (useEditorStore.getState().viewMode === 'planta') requestCamera('top')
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
    <BarMenu
      width="w-60"
      title="Pavimento em que você está desenhando"
      label={
        <span className="max-w-40 truncate text-[var(--color-text)]">
          <span className="text-[var(--color-text-muted)]">Pavimento:</span> <b>{active?.name ?? '—'}</b>
        </span>
      }
    >
          <ul className="p-1.5">
            {sorted.map((level) => (
              <li key={level.id}>
                <button
                  type="button"
                  onClick={() => choose(level.id)}
                  onDoubleClick={() => setRenaming(level.id)}
                  title="Clique: desenhar neste pavimento · Duplo clique: renomear"
                  className={`flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs font-medium ${
                    level.id === activeLevelId ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : 'hover:bg-[var(--color-bg)]'
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate">{nameOf(level.id, level.name)}</span>
                  <span className="text-[10px] tabular-nums text-[var(--color-text-muted)]">
                    {level.elevation >= 0 ? '+' : ''}
                    {formatNumber(level.elevation)}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {active && (
            <div className="space-y-2 border-t border-[var(--color-border)] px-3 py-2">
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
    </BarMenu>
  )
}

/** Bases (PDF or picture) under the drawing. */
export function UnderlayMenu() {
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const setActiveLevelId = useEditorStore((s) => s.setActiveLevelId)
  const underlays = useEditorStore((s) => s.underlays)
  const selectedUnderlayId = useEditorStore((s) => s.selectedUnderlayId)
  const selectUnderlay = useEditorStore((s) => s.selectUnderlay)
  const updateUnderlay = useEditorStore((s) => s.updateUnderlay)
  return (
    <BarMenu label={underlays.length ? `Base PDF (${underlays.length})` : 'Base PDF'} title="PDF para desenhar por cima" align="right" width="w-60">
      <ul className="p-1.5">
              {underlays.map((u) => (
                <li key={u.id} className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      selectUnderlay(u.id)
                      if (u.levelId !== activeLevelId) setActiveLevelId(u.levelId)
                    }}
                    title={`${u.name} · ${levels.find((l) => l.id === u.levelId)?.name ?? ''}`}
                    className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-left ${
                      u.id === selectedUnderlayId ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : 'hover:bg-[var(--color-bg)]'
                    } ${u.visible ? '' : 'opacity-50'}`}
                  >
                    <span className="truncate text-xs font-medium">{u.name}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnderlayLocked(u.id, !u.locked)}
                    title={u.locked ? 'Travado no lugar: clique para destravar' : 'Travar no lugar'}
                    className={`px-1 text-[11px] ${u.locked ? '' : 'opacity-40 hover:opacity-100'}`}
                  >
                    {u.locked ? '🔒' : '🔓'}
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
      </ul>
    </BarMenu>
  )
}
