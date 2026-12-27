import { useEffect, useRef, useState } from 'react'
import { useWallTypes } from '@/modules/wall/wallTypes'
import { useEditorStore } from '@/store/editorStore'
import { useWallBuilder } from '@/components/wall/wallBuilderStore'
import { WallSwatch } from '@/components/wall/WallSwatch'
import { centimetres, faceSummary, materialLabel } from '@/components/wall/wallText'

/** Menu of the Parede button: which wall to draw with, and the way to the builder. */
export function WallFlyout({ top, left, onClose }: { top: number; left: number; onClose: () => void }) {
  const { types, activeId, setActive, duplicate, remove } = useWallTypes()
  const open = useWallBuilder((s) => s.open)
  const [removing, setRemoving] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // Defer so the click that opened the menu doesn't close it.
    const t = setTimeout(() => window.addEventListener('mousedown', onDown))
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const pick = (id: string | null) => {
    setActive(id)
    useEditorStore.getState().setActiveTool('wall.draw')
    onClose()
  }
  const build = (target: Parameters<typeof open>[0]) => {
    open(target)
    onClose()
  }
  const row = (on: boolean) =>
    `flex min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-md)] px-2 py-1.5 text-left transition hover:bg-[var(--color-bg)] ${on ? 'bg-[var(--color-accent-soft)]' : ''}`
  const small = 'rounded px-1 py-0.5 text-[11px] text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)]'

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Paredes"
      style={{ top, left, maxHeight: `calc(100vh - ${top + 12}px)` }}
      className="fixed z-50 flex w-80 flex-col rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-1.5 shadow-[var(--shadow-md)]"
    >
      <p className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Desenhar com</p>
      <button type="button" role="menuitemradio" aria-checked={activeId === null} onClick={() => pick(null)} className={`${row(activeId === null)} shrink-0 grow-0`}>
        <span className="min-w-0">
          <span className="block text-sm font-medium">Parede comum</span>
          <span className="block text-[11px] text-[var(--color-text-muted)]">Com a última configuração usada no painel</span>
        </span>
      </button>

      <div className="min-h-0 overflow-y-auto">
        {types.map((t) => (
          <div key={t.id} className="mt-0.5">
            <button type="button" role="menuitemradio" aria-checked={activeId === t.id} onClick={() => pick(t.id)} className={`${row(activeId === t.id)} w-full`}>
              <WallSwatch bands={t.bands.a} height={t.height} material={t.material} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{t.name}</span>
                <span className="block text-[11px] leading-snug text-[var(--color-text-muted)]">
                  {materialLabel(t.material)}, {centimetres(t.thickness)}. A: {faceSummary(t.bands.a)}. B: {faceSummary(t.bands.b)}.
                </span>
              </span>
            </button>
            <div className="flex gap-1 pl-11">
              {removing === t.id ? (
                <>
                  <button type="button" onClick={() => remove(t.id)} className="rounded px-1 py-0.5 text-[11px] font-semibold text-[var(--color-danger)]">
                    Excluir “{t.name}”
                  </button>
                  <button type="button" onClick={() => setRemoving(null)} className={small}>
                    Manter
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => build({ kind: 'type', id: t.id })} className={small}>
                    Editar
                  </button>
                  <button type="button" onClick={() => duplicate(t.id)} className={small}>
                    Duplicar
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoving(t.id)}
                    title="As paredes já desenhadas continuam como estão"
                    className={small}
                  >
                    Excluir
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => build({ kind: 'new' })}
        className="mt-1.5 shrink-0 rounded-[var(--radius-md)] bg-[var(--color-accent)] px-3 py-2 text-sm font-semibold text-white transition hover:opacity-90"
      >
        Montar nova parede
      </button>
    </div>
  )
}
