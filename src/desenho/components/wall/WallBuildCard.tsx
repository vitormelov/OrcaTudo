import type { ElementRecord } from '@/types'
import { hasFaceBands, WALL_FACES, wallBands, wallFaceMeasures } from '@/modules/wall'
import { flipWall, useWallTypes, wallTypePropsFor } from '@/modules/wall/wallTypes'
import { setElementsProps } from '@/modules/typeLibrary'
import { inputClass } from '@/components/ui/fields'
import { useEditorStore } from '@/store/editorStore'
import { formatArea } from '@/utils/format'
import { useWallBuilder } from '@/components/wall/wallBuilderStore'
import { WallSwatch } from '@/components/wall/WallSwatch'
import { faceSummary } from '@/components/wall/wallText'

/** On a drawn wall: which saved wall it is, how each face is made, and the way to the builder. */
export function WallBuildCard({ wall, elements }: { wall: ElementRecord; elements: ElementRecord[] }) {
  const types = useWallTypes((s) => s.types)
  const open = useWallBuilder((s) => s.open)
  const updateElementProps = useEditorStore((s) => s.updateElementProps)
  const banded = hasFaceBands(wall)
  const differ = banded || !!wall.props.faceFinishes || !!wall.props.finishRange || !!wall.props.existing
  const small = 'flex-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
  const current = types.find((t) => t.id === wall.props.wallTypeId)
  const measures = banded ? wallFaceMeasures(wall, elements) : []

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3">
      <p className="mb-2 text-xs font-semibold text-[var(--color-text)]">Montagem da parede</p>
      {types.length > 0 && (
        <select
          aria-label="Parede salva"
          className={`${inputClass} mb-2`}
          value={current?.id ?? ''}
          onChange={(e) => {
            const t = types.find((x) => x.id === e.target.value)
            if (t) setElementsProps([wall.id], (el) => wallTypePropsFor(el, t))
          }}
        >
          <option value="" disabled>
            Usar uma parede salva…
          </option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      {banded &&
        WALL_FACES.map((f, i) => (
          <div key={f.id} className="mb-2 flex items-start gap-2.5">
            <WallSwatch bands={wallBands(wall, f.id)} height={Number(wall.props.height ?? 2.8)} material={String(wall.props.material)} />
            <p className="min-w-0 text-[11px] leading-snug text-[var(--color-text-muted)]">
              <b className="text-[var(--color-text)]">{f.label}:</b> {faceSummary(wallBands(wall, f.id))}
              <br />
              {measures[i].bands.map((b) => formatArea(b.area)).join(' + ') || 'sem revestimento nesta altura'}
            </p>
          </div>
        ))}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => open({ kind: 'wall', id: wall.id })}
          className="w-full rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
        >
          {banded ? 'Editar no montador' : 'Abrir no montador'}
        </button>
        {differ && (
          <button type="button" title="Passa o acabamento da face A para a B, e o da B para a A" onClick={() => flipWall(wall.id)} className={small}>
            Inverter lados
          </button>
        )}
        {banded && (
          <button
            type="button"
            title="Volta ao revestimento simples, igual de baixo até em cima"
            onClick={() => updateElementProps(wall.id, { faceBands: undefined })}
            className={small}
          >
            Tirar faixas
          </button>
        )}
      </div>
    </div>
  )
}
