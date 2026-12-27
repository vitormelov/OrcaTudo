import { finishOf, layerDef, totalThickness, usualSkirting } from '@/modules/floor/layers'
import type { FloorType } from '@/modules/floor/floorTypes'

const model = (label: string, layers: string[], skirting = usualSkirting(finishOf(layers))) => ({
  label,
  type: { layers, skirting, color: layerDef(finishOf(layers) ?? '')?.color ?? '#a8a29e' } satisfies Omit<FloorType, 'id' | 'name'>,
})

/** Starting points of the builder. */
export const FLOOR_MODELS = [
  model('Contrapiso e piso', ['contrapiso', 'ceramica']),
  model('Térreo, sobre o solo', ['brita', 'lona', 'lastro', 'contrapiso', 'ceramica']),
  model('Banheiro', ['contrapiso', 'polimerica', 'ceramica']),
  model('Varanda ou laje exposta', ['contrapiso', 'manta3', 'mecanica', 'porcelanato']),
  model('Quarto com laminado', ['contrapiso', 'acustica', 'laminado']),
  model('Só contrapiso', ['contrapiso'], null),
]

const short = (id: string) => (layerDef(id)?.label ?? id).split(',')[0]

/** "Contrapiso, manta asfáltica, porcelanato", from the ground up. */
export function layersSummary(layers: string[]) {
  const names = layers.map((l, i) => (i ? short(l).charAt(0).toLowerCase() + short(l).slice(1) : short(l)))
  return names.join(', ')
}

export const thicknessText = (layers: string[]) =>
  `${(totalThickness(layers) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} cm`

/** The layers in section, the ground below. */
export function FloorSwatch({ layers, color }: { layers: string[]; color: string }) {
  const parts = layers.map((id) => {
    const d = layerDef(id)!
    return { h: Math.max(3, d.thickness * 180), color: d.group === 'acabamento' ? color : d.color }
  })
  const total = parts.reduce((s, p) => s + p.h, 0)
  let y = 36
  return (
    <svg width="28" height="36" viewBox="0 0 28 36" className="shrink-0 rounded-[3px] border border-black/20" aria-hidden>
      {parts.map((p, i) => {
        const h = (p.h / total) * 36
        y -= h
        return <rect key={i} x="0" y={y} width="28" height={h + 0.3} fill={p.color} stroke="#0002" strokeWidth="0.4" />
      })}
    </svg>
  )
}
