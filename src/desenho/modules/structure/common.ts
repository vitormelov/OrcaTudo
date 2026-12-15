import { lineFromCatalog, primaryLine } from '@/engine/quantify'
import type { QuantifyContext } from '@/engine/types'
import { useEditorStore } from '@/store/editorStore'
import type { ElementRecord, QuantityLineItem } from '@/types'

export const CONCRETE_COLOR = '#b6bcc6'

export const CODES = {
  concrete: '05.001.001',
  steel: '05.003.001',
  formFoundation: '05.002.001',
  formFrame: '05.002.010',
  formSlab: '05.002.020',
  formTube: '05.002.030',
  shoring: '05.004.001',
  precastSlab: '05.005.001',
  ribbedForm: '05.006.001',
  mesh: '05.006.010',
  ribbedDeck: '05.006.020',
  muckAway: '03.001.020',
  soilCompaction: '03.003.001',
  gravelBed: '03.003.010',
  plasticSheet: '03.003.020',
  excavation: '03.001.001',
  backfill: '03.001.010',
  leanConcrete: '03.002.001',
} as const

/** Concrete (primary line) + formwork + reinforcement for one reinforced-concrete piece. */
export function reinforcedConcreteLines(
  ctx: QuantifyContext,
  el: ElementRecord,
  category: string,
  volume: number,
  form: { code: string; area: number },
  steelRate: number,
): (QuantityLineItem | null)[] {
  return [
    primaryLine(lineFromCatalog(ctx.catalog, CODES.concrete, volume, category, el.id, el.type)),
    lineFromCatalog(ctx.catalog, form.code, form.area, category, el.id, el.type),
    lineFromCatalog(ctx.catalog, CODES.steel, volume * steelRate, category, el.id, el.type),
  ]
}

/** World Y of the top of the element's story (where beams and slabs sit). */
export function useLevelTop(element: ElementRecord): number {
  const level = useEditorStore((s) => s.levels.find((l) => l.id === element.placement.levelId))
  return (level?.elevation ?? 0) + (element.placement.offset ?? 0) + (level?.height ?? 3)
}

export function activeLevelHeight(): number {
  const s = useEditorStore.getState()
  return s.levels.find((l) => l.id === s.activeLevelId)?.height ?? 3
}

export const steelRateField = (defaultHint: number) => ({
  key: 'steelRate',
  label: `Taxa de aço (típico ${defaultHint})`,
  type: 'number' as const,
  unit: 'kg/m³',
  min: 20,
  max: 250,
  step: 5,
})

/** Clearance between a precast column and the cálice walls, each side (m) */
export const CALICE_GAP = 0.05
/** How close a column must be to a footing to count as sitting on it (m) */
export const LINK_TOLERANCE = 0.4

/** The footing connected to a column, if any (footing.props.columnId). */
export function linkedFooting(columnId: string, elements: ElementRecord[]): ElementRecord | undefined {
  return elements.find((e) => e.type === 'footing' && e.props.columnId === columnId)
}

/** The column a footing is connected to, if it still exists. */
export function linkedColumn(footing: ElementRecord, elements: ElementRecord[]): ElementRecord | undefined {
  const id = footing.props.columnId as string | undefined
  return id ? elements.find((e) => e.id === id && e.type === 'column') : undefined
}

/** A column's footprint along the world X and Z axes, honoring its 90° rotation. */
export function columnFootprint(column: ElementRecord): [number, number] {
  if (column.props.section === 'circular') {
    const d = Number(column.props.diameter ?? 0.3)
    return [d, d]
  }
  const b = Number(column.props.width ?? 0.15)
  const h = Number(column.props.depth ?? 0.3)
  return column.props.rotation === '90' ? [h, b] : [b, h]
}

/** How far below its level base a footing's top sits (the column's arranque length), m. */
export function footingTopDepth(footing: ElementRecord): number {
  return Math.max(0, Number(footing.props.depth ?? 1.5) - Number(footing.props.height ?? 0.4))
}
