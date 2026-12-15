import type { ElementRecord, Level, ViewRange } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { registry } from '@/engine/registry'
import { getElementWorldElevation } from '@/utils/levels'
import { columnHeight } from '@/modules/structure/column'

/*
 * Faixa da vista (like Revit's view range), quicker to change: one-click presets and four
 * heights measured from the floor of the plan's level.
 *
 * In the floor plan of a level, an element of that level shows:
 *  - normally (editable) when the cut plane crosses it or it is below the cut, down to `bottom`;
 *  - light (reference) when it is above the cut (up to `top`) or below `bottom` (down to `depth`);
 *  - not at all otherwise.
 * Elements of the levels below show light when they fit entirely between `depth` and the floor
 * (e.g. the slab under this story).
 */

export type ViewRangePreset = 'padrao' | 'arquitetura' | 'fundacao'

export const VIEW_RANGE_PRESETS: { id: ViewRangePreset; label: string; hint: string }[] = [
  { id: 'padrao', label: 'Padrão', hint: 'Tudo do pavimento: pilares, vigas, paredes (e fundações no térreo)' },
  { id: 'arquitetura', label: 'Arquitetura', hint: 'Corte a 1,20 m: paredes, portas e janelas; vigas e laje ficam claras' },
  { id: 'fundacao', label: 'Fundação', hint: 'Sapatas, blocos, estacas e o arranque dos pilares' },
]

function isLowest(level: Level, levels: Level[]) {
  return !levels.some((l) => l.elevation < level.elevation - 1e-6)
}

export function presetRange(preset: ViewRangePreset, level: Level, levels: Level[]): ViewRange {
  const H = level.height
  const low = isLowest(level, levels)
  switch (preset) {
    case 'arquitetura':
      return { top: H, cut: 1.2, bottom: 0, depth: -0.15 }
    case 'fundacao':
      return { top: 0.3, cut: 0.1, bottom: -15, depth: -15 }
    default:
      // Cut just under the slab above: beams are cut, the slab shows light.
      return { top: H, cut: round(H - 0.2), bottom: low ? -3 : 0, depth: low ? -3 : -0.15 }
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000

export function viewRangeOf(levelId: string | null, levels: Level[], ranges: Record<string, ViewRange>): ViewRange {
  const level = levels.find((l) => l.id === levelId) ?? levels[0]
  if (!level) return { top: 3, cut: 2.8, bottom: 0, depth: 0 }
  return ranges[level.id] ?? presetRange('padrao', level, levels)
}

/** Which preset the range equals, if any. */
export function matchingPreset(range: ViewRange, level: Level, levels: Level[]): ViewRangePreset | null {
  for (const p of VIEW_RANGE_PRESETS) {
    const r = presetRange(p.id, level, levels)
    if ((['top', 'cut', 'bottom', 'depth'] as const).every((k) => Math.abs(r[k] - range[k]) < 1e-6)) return p.id
  }
  return null
}

/** Keeps top ≥ cut ≥ bottom ≥ depth after one of them changes (the others make room). */
export function normalizeRange(range: ViewRange, changed: keyof ViewRange): ViewRange {
  const r = { ...range }
  const order: (keyof ViewRange)[] = ['top', 'cut', 'bottom', 'depth']
  const i = order.indexOf(changed)
  for (let k = i - 1; k >= 0; k--) r[order[k]] = Math.max(r[order[k]], r[order[k + 1]])
  for (let k = i + 1; k < order.length; k++) r[order[k]] = Math.min(r[order[k]], r[order[k - 1]])
  return r
}

/** Vertical extent of an element in world Y (approximate where exact isn't needed). */
export function verticalExtent(el: ElementRecord, levels: Level[]): [number, number] {
  const y = getElementWorldElevation(levels, el.placement)
  const level = levels.find((l) => l.id === el.placement.levelId)
  const top = y + (level?.height ?? 3)
  const p = el.props
  const n = (v: unknown, d: number) => (Number.isFinite(Number(v)) && v != null ? Number(v) : d)
  switch (el.type) {
    case 'column':
      return [y, y + columnHeight(el, levels)]
    case 'beam':
      return [top - n(p.height, 0.4), top]
    case 'slab': {
      const t = n(p.thickness, 0.1)
      return p.mode === 'piso' ? [y - t, y] : [top - t, top]
    }
    case 'footing':
      return [y - n(p.depth, 1.5), y]
    case 'pile':
      return [y - n(p.depth, 1.5) - n(p.length, 10), y - 0.3]
    case 'wall':
      return [y, y + n(p.height, 2.8)]
    case 'window': {
      const sill = n(p.sill, 1)
      return [y + sill, y + sill + n(p.height, 1)]
    }
    case 'door':
      return [y, y + n(p.height, 2.1)]
    case 'ceiling': {
      const h = y + n(p.height, 2.7)
      return [h, h]
    }
    case 'facility':
      return [y, y + 2.8]
    case 'parkingSpot':
      return [y, y + 1.5]
    case 'yard':
      return [y, y + 3]
    case 'tapumeOpening':
      return [y, y + 2.2]
    case 'tapume':
      return [y, y + n(p.height, 2.2)]
    case 'tree':
      return [y, y + 3]
    case 'paving':
      return [y, y + 0.1]
    case 'excavation':
      return [y - n(p.depth, 1), y]
    case 'floor':
    case 'site':
      return [y - 0.05, y]
    default:
      return [y, y]
  }
}

export type PlanVisibility = 'normal' | 'ghost' | 'hidden'

const EPS = 1e-3

export function planVisibility(
  el: ElementRecord,
  levels: Level[],
  activeLevelId: string | null,
  range: ViewRange,
): PlanVisibility {
  const active = levels.find((l) => l.id === activeLevelId) ?? levels[0]
  if (!active) return 'normal'
  // Ceilings belong to the reflected ceiling plan, never to the floor plan.
  if (el.type === 'ceiling') return 'hidden'
  const [z0, z1] = verticalExtent(el, levels).map((v) => v - active.elevation)
  if (el.placement.levelId !== active.id) {
    const own = levels.find((l) => l.id === el.placement.levelId)
    if (!own || own.elevation > active.elevation + EPS) return 'hidden'
    return z0 >= range.depth - EPS && z1 <= EPS ? 'ghost' : 'hidden'
  }
  if (z0 > range.top + EPS || z1 < range.depth - EPS) return 'hidden'
  if (z0 <= range.cut + EPS && z1 >= range.bottom - EPS) return 'normal'
  return 'ghost'
}

/** True when the element's package is switched off in the Completo workspace. */
export function packageOff(el: ElementRecord): boolean {
  const s = useEditorStore.getState()
  if (s.activePackage !== 'completo' || s.hiddenPackages.length === 0) return false
  const pkg = registry.get(el.type)?.package
  return !!pkg && s.hiddenPackages.includes(pkg)
}

/** Visibility in the current view (always normal in 3D, unless its package is off). */
export function visibilityNow(el: ElementRecord): PlanVisibility {
  const s = useEditorStore.getState()
  if (packageOff(el)) return 'hidden'
  if (s.viewMode !== 'planta') return 'normal'
  return planVisibility(el, s.levels, s.activeLevelId, viewRangeOf(s.activeLevelId, s.levels, s.viewRanges))
}
