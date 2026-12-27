import type { ElementRecord } from '@/types'
import { floorSidesOf, getFloorProps, toggleSkirting } from '@/modules/floor'
import { floorTypeProps, useFloorTypes } from '@/modules/floor/floorTypes'
import { SKIRTINGS } from '@/modules/floor/layers'
import { setElementsProps } from '@/modules/typeLibrary'
import { inputClass } from '@/components/ui/fields'
import { useEditorStore } from '@/store/editorStore'
import { formatLength } from '@/utils/format'
import { useFloorBuilder } from '@/components/floor/floorBuilderStore'
import { FloorSwatch, layersSummary, thicknessText } from '@/components/floor/floorText'

const card = 'rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3'
const title = 'mb-2 text-xs font-semibold text-[var(--color-text)]'

/** On a drawn floor: what it is made of, and which sides get skirting. */
export function FloorBuildCard({ floor, elements }: { floor: ElementRecord; elements: ElementRecord[] }) {
  const types = useFloorTypes((s) => s.types)
  const open = useFloorBuilder((s) => s.open)
  const updateElementProps = useEditorStore((s) => s.updateElementProps)
  const { layers, color, skirting } = getFloorProps(floor)
  const sides = floorSidesOf(floor, elements)
  const total = sides.reduce((s, x) => s + x.meters, 0)
  const markAll = (on: boolean) => updateElementProps(floor.id, { skirtingSides: Object.fromEntries(sides.map((s) => [s.index, on])) })
  const small = 'rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1 text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'

  return (
    <>
      <div className={card}>
        <p className={title}>Montagem do piso</p>
        {types.length > 0 && (
          <select
            aria-label="Piso salvo"
            className={`${inputClass} mb-2`}
            value={types.some((t) => t.id === floor.props.floorTypeId) ? String(floor.props.floorTypeId) : ''}
            onChange={(e) => {
              const t = types.find((x) => x.id === e.target.value)
              if (t) setElementsProps([floor.id], () => floorTypeProps(t))
            }}
          >
            <option value="" disabled>
              Usar um piso salvo…
            </option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <div className="mb-2 flex items-start gap-2.5">
          <FloorSwatch layers={layers} color={color} />
          <p className="min-w-0 text-[11px] leading-snug text-[var(--color-text-muted)]">
            {layersSummary(layers)}
            <br />
            {thicknessText(layers)} no total
          </p>
        </div>
        <button
          type="button"
          onClick={() => open({ kind: 'floor', id: floor.id })}
          className="w-full rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
        >
          Abrir no montador
        </button>
      </div>

      <div className={card}>
        <p className={title}>Rodapé{skirting && `: ${formatLength(total)}`}</p>
        <select
          aria-label="Tipo de rodapé"
          className={`${inputClass} mb-2`}
          value={skirting?.id ?? ''}
          onChange={(e) => updateElementProps(floor.id, { skirting: e.target.value || null })}
        >
          <option value="">Sem rodapé</option>
          {SKIRTINGS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        {skirting && (
          <>
            <ul className="mb-2 max-h-52 space-y-0.5 overflow-y-auto">
              {sides.map((s) => (
                <li key={s.index}>
                  <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-xs hover:bg-[var(--color-bg)]">
                    <input type="checkbox" checked={s.mark ?? s.wall} onChange={() => toggleSkirting(floor.id, s.index)} />
                    <span>Lado {s.index + 1}</span>
                    <span className="text-[var(--color-text-muted)]">{s.wall ? 'com parede' : 'sem parede'}</span>
                    <span className="ml-auto tabular-nums">{formatLength(s.meters)}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => updateElementProps(floor.id, { skirtingSides: undefined })} className={small}>
                Só onde há parede
              </button>
              <button type="button" onClick={() => markAll(true)} className={small}>
                Todos
              </button>
              <button type="button" onClick={() => markAll(false)} className={small}>
                Nenhum
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-snug text-[var(--color-text-muted)]">As portas já saem da medida. Também dá para clicar nas etiquetas de cada lado, no desenho.</p>
          </>
        )}
      </div>
    </>
  )
}
