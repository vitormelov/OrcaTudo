import type { ComponentType } from 'react'
import type { ElementPart } from '@/engine/existing'
import type {
  CostItem,
  PackageId,
  ElementPlacement,
  ElementRecord,
  Level,
  ModelAlert,
  QuantityLineItem,
  Vec2,
  Vec3,
} from '@/types'

export interface PropertyField {
  key: string
  label: string
  type: 'number' | 'text' | 'color' | 'select'
  unit?: string
  min?: number
  max?: number
  step?: number
  /** Fixed choices, or built from the model (e.g. the project's levels) */
  options?: { value: string; label: string }[] | ((element: ElementRecord) => { value: string; label: string }[])
  /** Show the field only when this returns true (e.g. cálice sizes only with cálice on) */
  showIf?: (element: ElementRecord, elements?: ElementRecord[]) => boolean
}

export interface QuantifyContext {
  elements: ElementRecord[]
  catalog: CostItem[]
  levels: Level[]
  getRelated: (elementId: string) => ElementRecord[]
  getByHost: (hostId: string) => ElementRecord[]
}

/**
 * A budget rule: looks at the whole model and adds the services the drawn elements
 * imply (excavation for footings, shoring for suspended slabs, tapume for the lot…).
 * Every line it returns should carry a `reason`.
 */
export interface BudgetRule {
  id: string
  /** Short name, e.g. "Tapume" */
  title: string
  /** Why the service is needed, in plain words */
  why: string
  /** What makes the rule kick in, e.g. "Delimite o terreno" */
  trigger: string
  pkg: PackageId
  apply: (ctx: QuantifyContext) => QuantityLineItem[]
}

/** Finds incomplete or inconsistent parts of the model (pilar sem sapata…). */
export type ModelCheck = (ctx: QuantifyContext) => ModelAlert[]

export interface ElementGeometry {
  vertices?: Vec2[]
  height?: number
  thickness?: number
  start?: Vec3
  end?: Vec3
}

export interface CreateElementArgs {
  props?: Record<string, unknown>
  transform?: Partial<ElementRecord['transform']>
  relations?: ElementRecord['relations']
  placement?: ElementPlacement
  name?: string
}

export interface ToolPointerEvent {
  point: Vec3
  snapped: Vec2
  button: number
  shiftKey: boolean
  elementId?: string
  nativeEvent: PointerEvent
}

export interface ToolSession {
  toolId: string
  draftVertices: Vec2[]
  measurePoints: Vec2[]
  preview?: Record<string, unknown>
}

export interface ToolDefinition {
  id: string
  label: string
  icon: string
  elementType?: string
  cursor?: string
  onActivate?: () => void
  onDeactivate?: () => void
  onPointerDown?: (event: ToolPointerEvent, session: ToolSession) => void
  onPointerMove?: (event: ToolPointerEvent, session: ToolSession) => void
  onKeyDown?: (event: KeyboardEvent, session: ToolSession) => void
  /**
   * What a click would create at `at` (the drawing's points so far in `draft`): shown
   * translucent under the cursor before the click. Null = nothing to show there.
   */
  preview?: (at: Vec2, draft: Vec2[]) => Omit<ElementRecord, 'id' | 'meta'> | null
}

export interface ElementRenderProps {
  element: ElementRecord
  selected: boolean
  /** Rendered translucent and click-through (element on a level above the active one) */
  ghost?: boolean
  onSelect: (id: string, point?: Vec3, nativeEvent?: Event) => void
}

export interface ElementModule {
  type: string
  label: string
  /** Discipline package the element belongs to */
  package: PackageId
  defaultProps: Record<string, unknown>
  defaultName: (index: number) => string
  create: (args: CreateElementArgs) => Omit<ElementRecord, 'id' | 'meta'>
  update?: (element: ElementRecord, patch: Partial<ElementRecord>) => ElementRecord
  validate?: (element: ElementRecord) => string | null
  geometry: (element: ElementRecord) => ElementGeometry
  quantify: (element: ElementRecord, ctx: QuantifyContext) => QuantityLineItem[]
  /** Pieces that can be marked one by one as already there; without it, all or nothing */
  parts?: (element: ElementRecord) => ElementPart[]
  propertiesSchema: PropertyField[]
  /**
   * Adjust a props edit before it is applied (e.g. switching a slab to nervurada
   * also sets a sensible height). Returns the patch to apply.
   */
  adjustProps?: (element: ElementRecord, patch: Record<string, unknown>) => Record<string, unknown>
  /** Props the next drawn element of this type takes from the last one edited in the panel */
  stickyProps?: string[]
  /**
   * While dragging: the element adjusted to a place it can stand (e.g. pushed back inside
   * its area), or null if it can't stand there at all.
   */
  fitPlacement?: (element: ElementRecord, elements: ElementRecord[]) => ElementRecord | null
  tools?: ToolDefinition[]
  Render: ComponentType<ElementRenderProps>
}

export type BuiltinToolId =
  | 'select'
  | 'room.draw'
  | 'measure'
  | 'edit'
  | 'delete'
  | 'floor.draw'
  | 'wall.draw'
  | 'ceiling.create'
  | 'door.place'
  | 'window.place'
  | 'footing.place'
  | 'column.place'
  | 'beam.draw'
  | 'slab.draw'

/** Future extension hooks — not implemented in v1 */
export interface FutureExtensionSlot {
  /** Pillars, beams, stairs, roofs, MEP, furniture, IFC/DXF, AI plan import */
  reserved: true
}
