export type Vec3 = [number, number, number]
export type Vec2 = [number, number]

export interface Transform3D {
  position: Vec3
  rotation: Vec3
  scale: Vec3
}

export interface ElementRelations {
  parentId?: string
  hostId?: string
  roomId?: string
}

export interface ElementMeta {
  createdAt: number
  updatedAt: number
}

/** Revit-style placement: level + offset from that plane */
export interface ElementPlacement {
  levelId: string
  /** Vertical offset from the level plane (meters) */
  offset: number
}

export interface Level {
  id: string
  name: string
  /** Absolute Y elevation from project origin */
  elevation: number
  /** Story height used to place the next level above */
  height: number
  index: number
}

export interface ElementRecord {
  id: string
  type: string
  name: string
  transform: Transform3D
  props: Record<string, unknown>
  relations: ElementRelations
  placement: ElementPlacement
  meta: ElementMeta
}

export interface ProjectMeta {
  id: string
  name: string
  client: string
  city: string
  state: string
  builtArea: number
  /** Last computed budget total (with BDI) — shown in the project list */
  estimatedTotal?: number
  notes: string
  ownerId: string
  createdAt: number
  updatedAt: number
}

export interface BudgetSettings {
  /** BDI (Benefícios e Despesas Indiretas) in percent */
  bdi: number
  /** Per-project unit price overrides, keyed by catalog code */
  priceOverrides: Record<string, number>
  /** Budget rules the user switched off (e.g. no tapume for this job) */
  disabledRules: string[]
}

/**
 * Base (underlay): a PDF page or picture laid on a level to draw over, like a linked
 * PDF in Revit. The image itself stays in the browser (IndexedDB) under imageKey.
 */
export interface Underlay {
  id: string
  name: string
  levelId: string
  /** Picture part: photos and logos of a PDF, a scan, or an image file */
  imageKey?: string
  /** Lines, fills and letters read from the PDF (crisp at any zoom), stored like the image */
  vectorKey?: string
  /** Black and white: black lines, gray fills and pictures */
  monochrome?: boolean
  /** Sizes are in points of paper (1/72 in), so metersPerPixel is exactly the drawing scale */
  inPoints?: boolean
  /** False: the cursor does not snap to its lines */
  snap?: boolean
  /** Image size in pixels (PDF: page size in points) */
  pixelWidth: number
  pixelHeight: number
  /** Real-world size of one pixel */
  metersPerPixel: number
  /** Center of the image in plan */
  position: Vec2
  /** Degrees, counter-clockwise seen from above */
  rotation: number
  opacity: number
  visible: boolean
  /** Pinned in place (like Revit's pin): clicks and drags pass through it */
  locked?: boolean
}

/**
 * Faixa da vista of a floor plan (like Revit's view range). Heights in meters from the
 * floor of the plan's level: top ≥ cut ≥ bottom ≥ depth.
 */
export interface ViewRange {
  /** Faixa principal superior: above it nothing shows */
  top: number
  /** Plano de corte: what it cuts or what is below it (down to bottom) shows normally */
  cut: number
  /** Faixa principal inferior */
  bottom: number
  /** Profundidade da vista: between it and bottom, shown light (beyond) */
  depth: number
}

export interface ProjectDocument {
  elements: ElementRecord[]
  levels: Level[]
  underlays?: Underlay[]
  /** Faixa da vista per level (missing: the default preset) */
  viewRanges?: Record<string, ViewRange>
  budget?: BudgetSettings
  version: number
}

export interface Project {
  meta: ProjectMeta
  document: ProjectDocument
}

/** Modeling packages ("disciplinas"); the budget has its own view */
/** 'terreno' is shown as Canteiro */
export type PackageId = 'terreno' | 'terraplenagem' | 'estrutural' | 'arquitetura' | 'instalacoes'
/** 'completo': every discipline together, all solid (none shown as translucent context). */
export type WorkspaceId = PackageId | 'completo' | 'orcamento'
/** Workspaces that show the model (everything but the budget). */
export type ModelWorkspaceId = Exclude<WorkspaceId, 'orcamento'>

export type InsumoType = 'material' | 'mao_de_obra' | 'equipamento'

/** Basic resource (material, labor hour, equipment) with a unit price */
export interface Insumo {
  code: string
  description: string
  unit: string
  type: InsumoType
  price: number
}

/** Service composition: a unit of work made of insumos × coefficients */
export interface Composicao {
  code: string
  description: string
  origin: string
  unit: string
  items: { insumo: string; coef: number }[]
}

/** A composition priced from its insumos (the unit the budget lines reference) */
export interface CostItem {
  code: string
  description: string
  origin: string
  unit: string
  unitPrice: number
  /** Catalog price before any project override */
  basePrice?: number
}

export interface QuantityLineItem {
  code: string
  description: string
  origin: string
  unit: string
  unitPrice: number
  /** Catalog price before any project override */
  basePrice?: number
  quantity: number
  subtotal: number
  category: string
  /** The line that measures the element itself (used for the area/length totals) */
  primary?: boolean
  elementId?: string
  elementType?: string
  /** Set when the line was deduced by a budget rule rather than drawn */
  ruleId?: string
  /** Why this service is in the budget, in plain words */
  reason?: string
}

/** How a budget rule turned out for the current model (shown in the Assistente) */
export interface RuleResult {
  id: string
  title: string
  why: string
  /** When the rule kicks in, for rules that don't apply yet */
  trigger: string
  pkg: PackageId
  enabled: boolean
  /** Number of budget lines it produced */
  lines: number
  total: number
}

/** Something in the model that looks incomplete or inconsistent */
export interface ModelAlert {
  id: string
  severity: 'warn' | 'info'
  text: string
  elementId?: string
  pkg?: PackageId
}

export interface QuantitySummary {
  floorsArea: number
  wallsArea: number
  ceilingsArea: number
  skirtingLength: number
  doorsCount: number
  windowsCount: number
  /** Sum of line items (custo direto) */
  directTotal: number
  bdiValue: number
  /** directTotal + BDI */
  estimatedTotal: number
  lineItems: QuantityLineItem[]
  rules: RuleResult[]
  alerts: ModelAlert[]
}

export const DEFAULT_BUDGET: BudgetSettings = { bdi: 0, priceOverrides: {}, disabledRules: [] }

export const IDENTITY_TRANSFORM: Transform3D = {
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
}
