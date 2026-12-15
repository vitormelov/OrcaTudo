import { useEditorStore } from '@/store/editorStore'
import { NumberField } from '@/components/ui/fields'
import { deleteUnderlayImage } from '@/services/underlayImages'
import { startUnderlayTool } from '@/modules/underlay/tools'
import { formatNumber } from '@/utils/format'

const input =
  'mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-accent)]'
const btn =
  'rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1.5 text-xs font-medium hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]'

/** Characteristics of the selected base (PDF/imagem). */
export function UnderlayCard() {
  const u = useEditorStore((s) => s.underlays.find((x) => x.id === s.selectedUnderlayId))
  const levels = useEditorStore((s) => s.levels)
  const update = useEditorStore((s) => s.updateUnderlay)
  const remove = useEditorStore((s) => s.removeUnderlay)
  const select = useEditorStore((s) => s.selectUnderlay)
  if (!u) return null
  const w = u.pixelWidth * u.metersPerPixel
  const h = u.pixelHeight * u.metersPerPixel

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Base (PDF / imagem)</p>
        <input value={u.name} onChange={(e) => update(u.id, { name: e.target.value })} className={`${input} font-semibold`} />
      </div>
      <p className="text-xs text-[var(--color-text-muted)]">
        Tamanho real: {formatNumber(w)} × {formatNumber(h)} m.{' '}
        {u.vectorKey
          ? 'As linhas foram lidas do PDF (vetoriais): ficam nítidas em qualquer zoom.'
          : 'Imagem (sem linhas vetoriais).'}{' '}
        Fica de fundo para desenhar por cima: os cliques passam por ela.
      </p>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={btn} onClick={() => startUnderlayTool('underlay.calibrate')}>
          Calibrar escala
        </button>
        <button type="button" className={btn} onClick={() => startUnderlayTool('underlay.move')}>
          Mover
        </button>
      </div>

      <label className="block text-xs font-medium text-[var(--color-text-muted)]">
        Transparência ({Math.round((1 - u.opacity) * 100)}%)
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={u.opacity}
          onChange={(e) => update(u.id, { opacity: Number(e.target.value) })}
          className="mt-1 w-full"
        />
      </label>

      {u.vectorKey && (
        <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-muted)]">
          <input type="checkbox" checked={!!u.monochrome} onChange={(e) => update(u.id, { monochrome: e.target.checked })} />
          Linhas pretas (ignorar as cores do PDF)
        </label>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs font-medium text-[var(--color-text-muted)]">
          Rotação (°)
          <NumberField min={-360} max={360} step={1} value={u.rotation} onCommit={(rotation) => update(u.id, { rotation })} className={input} />
        </label>
        <label className="block text-xs font-medium text-[var(--color-text-muted)]">
          Pavimento
          <select value={u.levelId} onChange={(e) => update(u.id, { levelId: e.target.value })} className={input}>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex gap-2">
        <button type="button" className={`${btn} flex-1`} onClick={() => update(u.id, { visible: !u.visible })}>
          {u.visible ? 'Ocultar' : 'Mostrar'}
        </button>
        <button
          type="button"
          className={`${btn} flex-1 hover:!border-red-500 hover:!text-red-600`}
          onClick={() => {
            if (!window.confirm(`Remover a base "${u.name}" do projeto?`)) return
            remove(u.id)
            void deleteUnderlayImage(u.imageKey)
          }}
        >
          Remover
        </button>
      </div>
      <button type="button" className="text-left text-xs text-[var(--color-text-muted)] underline" onClick={() => select(null)}>
        Fechar
      </button>
    </div>
  )
}
