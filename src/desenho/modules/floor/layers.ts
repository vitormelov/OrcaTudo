/*
 * What a floor can be made of, from the ground up. The thickness of each layer is the one
 * of its service (the price is per m² of that thickness), so it isn't a free number.
 */

export type LayerGroup = 'base' | 'regularizacao' | 'protecao' | 'acabamento'
export type LayerLook = 'concreto' | 'argamassa' | 'brita' | 'liso' | 'ceramica' | 'porcelanato' | 'madeira' | 'granulado'

export interface FloorLayerDef {
  id: string
  label: string
  group: LayerGroup
  /** Real thickness, m */
  thickness: number
  code: string
  color: string
  look: LayerLook
  /** Usual place in the stack: where a new layer goes in */
  order: number
}

export const FLOOR_LAYERS: FloorLayerDef[] = [
  { id: 'brita', label: 'Lastro de brita, 5 cm', group: 'base', thickness: 0.05, code: '03.003.010', color: '#9b9790', look: 'brita', order: 0 },
  { id: 'lona', label: 'Lona plástica', group: 'base', thickness: 0.0002, code: '03.003.020', color: '#26282c', look: 'liso', order: 1 },
  { id: 'lastro', label: 'Lastro de concreto magro, 5 cm', group: 'base', thickness: 0.05, code: '03.002.001', color: '#b3b0a9', look: 'concreto', order: 2 },
  { id: 'isopor', label: 'Isolamento térmico (isopor), 2 cm', group: 'protecao', thickness: 0.02, code: '08.003.040', color: '#f2f5f7', look: 'liso', order: 3 },
  { id: 'contrapiso', label: 'Contrapiso, 3 cm', group: 'regularizacao', thickness: 0.03, code: '08.002.010', color: '#a89f90', look: 'argamassa', order: 4 },
  { id: 'contrapiso6', label: 'Contrapiso alto, 6 cm', group: 'regularizacao', thickness: 0.06, code: '08.002.020', color: '#a89f90', look: 'argamassa', order: 4 },
  { id: 'tinta', label: 'Tinta asfáltica', group: 'protecao', thickness: 0.001, code: '08.003.020', color: '#1f2023', look: 'liso', order: 5 },
  { id: 'polimerica', label: 'Argamassa polimérica com tela', group: 'protecao', thickness: 0.003, code: '08.003.010', color: '#6f7d86', look: 'liso', order: 5 },
  { id: 'manta3', label: 'Manta asfáltica, 3 mm', group: 'protecao', thickness: 0.003, code: '08.003.001', color: '#2b2d31', look: 'liso', order: 5 },
  { id: 'manta4', label: 'Manta asfáltica, 4 mm', group: 'protecao', thickness: 0.004, code: '08.003.002', color: '#2b2d31', look: 'liso', order: 5 },
  { id: 'mecanica', label: 'Proteção mecânica, 2 cm', group: 'protecao', thickness: 0.02, code: '08.003.030', color: '#bdb4a4', look: 'argamassa', order: 6 },
  { id: 'acustica', label: 'Manta acústica, 3 mm', group: 'protecao', thickness: 0.003, code: '08.003.050', color: '#7fa6c9', look: 'liso', order: 7 },
  { id: 'ceramica', label: 'Cerâmica', group: 'acabamento', thickness: 0.012, code: '08.001.001', color: '#e6e1d6', look: 'ceramica', order: 9 },
  { id: 'porcelanato', label: 'Porcelanato', group: 'acabamento', thickness: 0.015, code: '08.001.010', color: '#ece9e3', look: 'porcelanato', order: 9 },
  { id: 'cimento', label: 'Cimento queimado', group: 'acabamento', thickness: 0.03, code: '08.001.020', color: '#a3a29e', look: 'concreto', order: 9 },
  { id: 'vinilico', label: 'Vinílico', group: 'acabamento', thickness: 0.002, code: '08.001.030', color: '#c39a6b', look: 'madeira', order: 9 },
  { id: 'laminado', label: 'Laminado de madeira', group: 'acabamento', thickness: 0.008, code: '08.001.040', color: '#b98a58', look: 'madeira', order: 9 },
  { id: 'taco', label: 'Taco de madeira', group: 'acabamento', thickness: 0.02, code: '08.001.050', color: '#9a6236', look: 'madeira', order: 9 },
  { id: 'granito', label: 'Granito', group: 'acabamento', thickness: 0.02, code: '08.001.060', color: '#8d8c8a', look: 'granulado', order: 9 },
  { id: 'granilite', label: 'Granilite', group: 'acabamento', thickness: 0.01, code: '08.001.070', color: '#cfccc4', look: 'granulado', order: 9 },
]

export const LAYER_GROUPS: { id: LayerGroup; label: string }[] = [
  { id: 'base', label: 'Base sobre o solo' },
  { id: 'regularizacao', label: 'Regularização' },
  { id: 'protecao', label: 'Mantas e proteção' },
]

const byId = new Map(FLOOR_LAYERS.map((l) => [l.id, l]))
export const layerDef = (id: string) => byId.get(id)

export const FLOOR_FINISHES = FLOOR_LAYERS.filter((l) => l.group === 'acabamento')
export const isFinish = (id: string) => byId.get(id)?.group === 'acabamento'

export interface SkirtingDef {
  id: string
  label: string
  height: number
  thickness: number
  code: string
  color: string
}

export const SKIRTINGS: SkirtingDef[] = [
  { id: 'ceramico', label: 'Cerâmico, 7 cm', height: 0.07, thickness: 0.012, code: '08.020.001', color: '#d8d2c5' },
  { id: 'porcelanato', label: 'Porcelanato, 10 cm', height: 0.1, thickness: 0.015, code: '08.020.010', color: '#dedad2' },
  { id: 'cimentado', label: 'Cimentado, 7 cm', height: 0.07, thickness: 0.015, code: '08.020.020', color: '#92918d' },
  { id: 'madeira', label: 'Madeira, 7 cm', height: 0.07, thickness: 0.015, code: '08.020.030', color: '#8a5530' },
  { id: 'vinilico', label: 'Vinílico, 5 cm', height: 0.05, thickness: 0.01, code: '08.020.040', color: '#f4f3ef' },
  { id: 'granito', label: 'Granito, 10 cm', height: 0.1, thickness: 0.02, code: '08.020.050', color: '#7c7b79' },
  { id: 'granilite', label: 'Granilite, 10 cm', height: 0.1, thickness: 0.02, code: '08.020.060', color: '#bdb9b0' },
]
export const skirtingDef = (id: string | null) => SKIRTINGS.find((s) => s.id === id) ?? null

/** Skirting that usually goes with each finish. */
const USUAL_SKIRTING: Record<string, string> = {
  ceramica: 'ceramico',
  porcelanato: 'porcelanato',
  cimento: 'cimentado',
  vinilico: 'vinilico',
  laminado: 'madeira',
  taco: 'madeira',
  granito: 'granito',
  granilite: 'granilite',
}
export const usualSkirting = (finish: string | null) => (finish && USUAL_SKIRTING[finish]) || null

export const finishOf = (layers: string[]): string | null => layers.find(isFinish) ?? null

/** Puts a finish on top (or none), keeping what is under it. */
export function withFinish(layers: string[], finish: string | null): string[] {
  const under = layers.filter((l) => !isFinish(l))
  return finish ? [...under, finish] : under
}

/** Adds a layer at its usual place, over the ones of the same kind. */
export function addLayer(layers: string[], id: string): string[] {
  const order = byId.get(id)?.order ?? 0
  const at = layers.findIndex((l) => (byId.get(l)?.order ?? 0) > order)
  return at < 0 ? [...layers, id] : [...layers.slice(0, at), id, ...layers.slice(at)]
}

/** Moves a layer one place up (+1) or down (−1); the finish stays on top. */
export function moveLayer(layers: string[], index: number, by: 1 | -1): string[] {
  const to = index + by
  if (to < 0 || to >= layers.length || isFinish(layers[index]) || isFinish(layers[to])) return layers
  const next = [...layers]
  ;[next[index], next[to]] = [next[to], next[index]]
  return next
}

/** Only known layers, with at most one finish and on top. */
export function normalizeLayers(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const known = raw.map(String).filter((id) => byId.has(id))
  return withFinish(known, finishOf(known))
}

export const totalThickness = (layers: string[]) => layers.reduce((s, l) => s + (byId.get(l)?.thickness ?? 0), 0)

/** An asphalt membrane needs mortar over it before anything is glued on top. */
export function bareMembrane(layers: string[]): boolean {
  const i = Math.max(layers.lastIndexOf('manta3'), layers.lastIndexOf('manta4'))
  if (i < 0) return false
  return !layers.slice(i + 1).some((l) => l === 'mecanica' || l === 'contrapiso' || l === 'contrapiso6')
}
