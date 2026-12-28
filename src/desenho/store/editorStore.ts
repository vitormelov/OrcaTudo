import { create } from 'zustand'
import { rememberProps } from '@/modules/sticky'
import { historyManager, type HistoryStep } from '@/engine/history'
import { registry } from '@/engine/registry'
import { onlyFinishes } from '@/engine/existing'
import { persistenceBridge } from '@/engine/persistence'
import { quantifyAll } from '@/engine/quantify'
import { getByHost } from '@/engine/quantify'
import type { SnapCandidate, SnapKind } from '@/engine/snap'
/** Who is drawing (from the Orça Obra login). */
export interface AuthUser {
  uid: string
  email: string | null
}
import { costCatalogService, type PricedCatalog } from '@/services/costCatalog'
import type { CatalogoIndexado } from '@/sync/catalogoEmpresa'
import { projectService } from '@/services/projects'
import {
  DEFAULT_BUDGET,
  type BudgetSettings,
  type ElementPlacement,
  type ElementRecord,
  type Level,
  type Project,
  type ProjectMeta,
  type QuantitySummary,
  type Vec2,
  type Underlay,
  type ViewRange,
  type WorkspaceId,
  type PackageId,
} from '@/types'
import { createId, stampMeta, touchMeta } from '@/utils/id'
import {
  addLevel,
  removeEdgeLevel,
  createDefaultLevels,
  MAX_LEVELS,
  recomputeElevations,
} from '@/utils/levels'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
export type CameraCommand = {
  type: 'top' | 'iso' | 'fit' | 'corte' | 'view'
  nonce: number
  /** 'view': where to look from (model → camera) */
  dir?: [number, number, number]
  /** 'view': also frame everything (coming from planta/corte) */
  frame?: boolean
}
/** Corte A looks north (cut across X), corte B looks west (cut across Z) */
export type SectionDir = 'A' | 'B'
export type BudgetTab = 'assistente' | 'servicos' | 'insumos'
export interface PileDefaults {
  diameter: number
  length: number
  rebarLength: number
}

/** Kind of foundation the Sapata tool places (chosen in the toolbar flyout) */
export interface FootingPreset {
  type: 'bloco' | 'calice' | 'estacas' | 'sapata'
  shape: 'retangular' | 'triangular'
}
export type NewElement = Omit<ElementRecord, 'id' | 'meta'> & { id?: string }

export interface EditorState {
  user: AuthUser | null
  /** False until the auth provider has reported the current session */
  authReady: boolean
  project: Project | null
  elements: ElementRecord[]
  levels: Level[]
  budget: BudgetSettings
  /** Current workspace: a modeling package or the budget view */
  activePackage: WorkspaceId
  activeLevelId: string | null
  selectedIds: string[]
  activeToolId: string
  draftVertices: Vec2[]
  measurePoints: Vec2[]
  measureDistance: number | null
  snapCursor: Vec2 | null
  snapKind: SnapKind
  saveStatus: SaveStatus
  summary: QuantitySummary
  cameraDistance: number
  cameraCommand: CameraCommand | null
  /** 'planta': orthographic view straight down (planta baixa) · '3d': perspective */
  viewMode: '3d' | 'planta' | 'corte'
  /** Packages switched off in the Completo workspace: not drawn, not clickable, no snaps */
  hiddenPackages: PackageId[]
  togglePackageHidden: (pkg: PackageId) => void
  sectionDir: SectionDir
  openSection: (dir: SectionDir) => void
  hiddenTypes: string[]
  notice: { text: string; id: number } | null

  setUser: (user: AuthUser | null) => void
  loadProject: (project: Project) => void
  clearProject: () => void
  setActiveTool: (toolId: string) => void
  setActivePackage: (pkg: WorkspaceId) => void
  setActiveLevelId: (id: string) => void
  setLevels: (levels: Level[]) => void
  addPavement: (opts?: { name?: string; below?: boolean }) => boolean
  removeTopPavement: (id?: string) => boolean
  updateLevel: (id: string, patch: Partial<Level>) => void
  setSelectedIds: (ids: string[]) => void
  selectOne: (id: string | null) => void
  toggleSelected: (id: string) => void
  setDraftVertices: (vertices: Vec2[]) => void
  setMeasurePoints: (points: Vec2[]) => void
  setMeasureDistance: (d: number | null) => void
  setSnapCursor: (point: Vec2 | null, kind?: SnapKind) => void
  setCameraDistance: (d: number) => void
  requestCamera: (type: Exclude<CameraCommand['type'], 'view'>) => void
  /** 3D view from a direction (the view cube) */
  requestView: (dir: [number, number, number]) => void
  toggleHiddenType: (type: string) => void
  notify: (text: string) => void
  setElements: (elements: ElementRecord[], pushHistory?: boolean) => void
  addElement: (element: NewElement) => string
  /** Adds several elements as a single undo step */
  addElements: (elements: NewElement[], asIs?: boolean) => string[]
  /** What is drawn from now on is already there (asIs: copies keep what they were) */
  drawExisting: boolean
  setDrawExisting: (on: boolean) => void
  updateElement: (id: string, patch: Partial<ElementRecord>) => void
  updateElementProps: (id: string, props: Record<string, unknown>) => void
  /** Live update while dragging — no undo entry; finish with commitPreview */
  previewElementProps: (id: string, props: Record<string, unknown>) => void
  /** Records everything changed since `before` as a single undo step */
  commitPreview: (before: ElementRecord[]) => void
  updateElementPlacement: (id: string, placement: Partial<ElementPlacement>) => void
  deleteSelected: () => void
  deleteElements: (ids: string[]) => void
  applyHistoryStep: (step: HistoryStep | null) => void
  undo: () => void
  redo: () => void
  setBdi: (bdi: number) => void
  setPriceOverride: (code: string, price: number | null) => void
  /** Switch a deduced service (budget rule) on or off for this project */
  toggleRule: (ruleId: string) => void
  /** Which tab the Orçamento workspace shows */
  budgetTab: BudgetTab
  setBudgetTab: (tab: BudgetTab) => void
  footingPreset: FootingPreset
  setFootingPreset: (preset: Partial<FootingPreset>) => void
  /** Diameter/length the Estaca tool uses for the next piles */
  pileDefaults: PileDefaults
  setPileDefaults: (defaults: Partial<PileDefaults>) => void
  recomputeSummary: () => void
  /** Orça Obra: precificar pelo catálogo da empresa (null volta ao catálogo do editor) */
  setCatalogoEmpresa: (idx: CatalogoIndexado | null) => void
  configureAutosave: () => void
  touchAutosave: () => void
  updateMeta: (patch: Partial<ProjectMeta>) => void
  /** 3D look: real materials (concrete, blocks…) or plain colors */
  appearance: 'material' | 'cor'
  setAppearance: (mode: 'material' | 'cor') => void
  /** Faixa da vista of each floor plan (by level id); missing → default preset */
  viewRanges: Record<string, ViewRange>
  setViewRange: (levelId: string, range: ViewRange) => void
  /** Bases (PDF/imagens) to draw over */
  underlays: Underlay[]
  selectedUnderlayId: string | null
  addUnderlay: (u: Underlay) => void
  updateUnderlay: (id: string, patch: Partial<Underlay>) => void
  /** Records a finished move of a base as one undo step */
  commitUnderlayMove: (id: string, before: Vec2) => void
  removeUnderlay: (id: string) => void
  selectUnderlay: (id: string | null) => void
}

const emptySummary: QuantitySummary = {
  floorsArea: 0,
  wallsArea: 0,
  ceilingsArea: 0,
  skirtingLength: 0,
  doorsCount: 0,
  windowsCount: 0,
  directTotal: 0,
  bdiValue: 0,
  estimatedTotal: 0,
  lineItems: [],
  rules: [],
  alerts: [],
}

let pricingCache: { budget: BudgetSettings; pricing: PricedCatalog } | null = null

/** Priced catalog for the project's budget settings (memoized per settings object). */
export function pricingFor(budget: BudgetSettings): PricedCatalog {
  if (pricingCache?.budget !== budget) {
    pricingCache = { budget, pricing: costCatalogService.priced(budget) }
  }
  return pricingCache.pricing
}

function recompute(elements: ElementRecord[], budget: BudgetSettings, levels: Level[]): QuantitySummary {
  return quantifyAll(elements, pricingFor(budget).items, budget.bdi, levels, budget.disabledRules)
}

let noticeTimer: ReturnType<typeof setTimeout> | null = null

export const useEditorStore = create<EditorState>((set, get) => ({
  user: null,
  authReady: false,
  project: null,
  elements: [],
  levels: [],
  budget: DEFAULT_BUDGET,
  activePackage: 'arquitetura',
  activeLevelId: null,
  selectedIds: [],
  activeToolId: 'select',
  draftVertices: [],
  measurePoints: [],
  measureDistance: null,
  snapCursor: null,
  snapKind: 'grid',
  saveStatus: 'idle',
  summary: emptySummary,
  cameraDistance: 30,
  cameraCommand: null,
  viewMode: '3d',
  hiddenPackages: (() => {
    try {
      return JSON.parse(localStorage.getItem('quantifica.hiddenPackages') ?? '[]') as PackageId[]
    } catch {
      return []
    }
  })(),
  togglePackageHidden: (pkg) => {
    const cur = get().hiddenPackages
    const next = cur.includes(pkg) ? cur.filter((p) => p !== pkg) : [...cur, pkg]
    localStorage.setItem('quantifica.hiddenPackages', JSON.stringify(next))
    const hidden = new Set(next)
    // what can no longer be seen can no longer stay selected
    const selectedIds = get().selectedIds.filter((id) => {
      const el = get().elements.find((e) => e.id === id)
      const p = el && registry.get(el.type)?.package
      return !p || !hidden.has(p)
    })
    set({ hiddenPackages: next, selectedIds })
  },
  sectionDir: 'A',
  hiddenTypes: [],
  notice: null,
  budgetTab: 'assistente',
  footingPreset: { type: 'bloco', shape: 'retangular' },
  pileDefaults: { diameter: 0.4, length: 10, rebarLength: 6 },

  drawExisting: false,
  setDrawExisting: (on) => set({ drawExisting: on }),

  setPileDefaults: (defaults) => set({ pileDefaults: { ...get().pileDefaults, ...defaults } }),

  setBudgetTab: (tab) => set({ budgetTab: tab }),

  setFootingPreset: (preset) => set({ footingPreset: { ...get().footingPreset, ...preset } }),

  toggleRule: (ruleId) => {
    const disabled = get().budget.disabledRules
    const budget = {
      ...get().budget,
      disabledRules: disabled.includes(ruleId) ? disabled.filter((r) => r !== ruleId) : [...disabled, ruleId],
    }
    set({ budget, summary: recompute(get().elements, budget, get().levels) })
    get().touchAutosave()
  },

  setUser: (user) => set({ user, authReady: true }),

  loadProject: (project) => {
    historyManager.clear()
    const levels =
      project.document.levels?.length > 0
        ? project.document.levels
        : createDefaultLevels()
    const stored = { ...DEFAULT_BUDGET, ...project.document.budget }
    const budget = {
      ...stored,
      priceOverrides: costCatalogService.sanitizeOverrides(stored.priceOverrides ?? {}),
      disabledRules: stored.disabledRules ?? [],
    }
    set({
      project,
      elements: structuredClone(project.document.elements),
      levels: structuredClone(levels),
      underlays: structuredClone(project.document.underlays ?? []),
      viewRanges: structuredClone(project.document.viewRanges ?? {}),
      drawExisting: false,
      selectedUnderlayId: null,
      budget,
      // A new, empty project starts where the job starts: on the lot.
      activePackage: project.document.elements.length === 0 ? 'terreno' : 'arquitetura',
      budgetTab: 'assistente',
      activeLevelId: levels.find((l) => l.index === 0)?.id ?? levels[0]?.id ?? null,
      selectedIds: [],
      draftVertices: [],
      measurePoints: [],
      measureDistance: null,
      snapCursor: null,
      activeToolId: 'select',
      summary: recompute(project.document.elements, budget, levels),
      saveStatus: 'idle',
      cameraCommand: { type: 'fit', nonce: Date.now() },
    })
    get().configureAutosave()
  },

  clearProject: () => {
    // Save anything still waiting on the debounce before leaving the editor.
    void persistenceBridge.flush()
    persistenceBridge.dispose()
    historyManager.clear()
    set({
      project: null,
      elements: [],
      levels: [],
      underlays: [],
      viewRanges: {},
      selectedUnderlayId: null,
      budget: DEFAULT_BUDGET,
      activeLevelId: null,
      selectedIds: [],
      summary: emptySummary,
      draftVertices: [],
      measurePoints: [],
      measureDistance: null,
      snapCursor: null,
      activeToolId: 'select',
      saveStatus: 'idle',
    })
  },

  setActivePackage: (pkg) =>
    set({
      activePackage: pkg,
      activeToolId: 'select',
      selectedIds: [],
      draftVertices: [],
      measurePoints: [],
      measureDistance: null,
      snapCursor: null,
    }),

  setActiveTool: (toolId) =>
    set({
      activeToolId: toolId,
      draftVertices: [],
      measurePoints: [],
      measureDistance: null,
      snapCursor: null,
    }),

  setActiveLevelId: (id) =>
    set({
      activeLevelId: id,
      draftVertices: [],
      measurePoints: [],
      measureDistance: null,
      snapCursor: null,
    }),

  setLevels: (levels) => {
    set({ levels, summary: recompute(get().elements, get().budget, levels) })
    get().touchAutosave()
  },

  addPavement: (opts) => {
    const next = addLevel(get().levels, opts)
    if (!next) return false
    set({
      levels: next,
      activeLevelId: (opts?.below ? next[0] : next[next.length - 1]).id,
      summary: recompute(get().elements, get().budget, next),
    })
    get().touchAutosave()
    return true
  },

  removeTopPavement: (id) => {
    const { levels, activeLevelId, elements, budget } = get()
    const sorted = [...levels].sort((a, b) => a.index - b.index)
    const top = (id ? sorted.find((l) => l.id === id) : null) ?? sorted[sorted.length - 1]
    if (!top || levels.length <= 1 || top.index === 0) return false

    const onTop = elements.filter((e) => e.placement.levelId === top.id)
    if (onTop.length > 0) {
      const ok = confirm(
        `O pavimento "${top.name}" possui ${onTop.length} elemento(s). Remover mesmo assim?`,
      )
      if (!ok) return false
    }

    const nextLevels = removeEdgeLevel(levels, top.id)
    if (!nextLevels) return false
    const fallbackId = nextLevels.find((l) => l.index === 0)?.id ?? nextLevels[0]?.id ?? null
    const nextElements = elements.filter((e) => e.placement.levelId !== top.id)
    set({
      levels: nextLevels,
      elements: nextElements,
      summary: recompute(nextElements, budget, nextLevels),
      activeLevelId: activeLevelId === top.id ? fallbackId : activeLevelId,
      selectedIds: [],
    })
    get().touchAutosave()
    return true
  },

  updateLevel: (id, patch) => {
    let levels = get().levels.map((l) => (l.id === id ? { ...l, ...patch } : l))
    if (patch.height != null || patch.elevation != null) {
      levels = recomputeElevations(levels)
      // Preserve ground elevation if user edited it on index 0
      if (patch.elevation != null) {
        const ground = levels.find((l) => l.index === 0)
        if (ground && ground.id === id) {
          levels = recomputeElevations(
            levels.map((l) =>
              l.id === id ? { ...l, elevation: patch.elevation! } : l,
            ),
          )
        }
      }
    }
    set({ levels, summary: recompute(get().elements, get().budget, levels) })
    get().touchAutosave()
  },

  setSelectedIds: (ids) => set({ selectedIds: ids, ...(ids.length ? { selectedUnderlayId: null } : {}) }),

  selectOne: (id) => set({ selectedIds: id ? [id] : [], selectedUnderlayId: null }),

  toggleSelected: (id) => {
    const ids = get().selectedIds
    set({ selectedIds: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] })
  },

  setDraftVertices: (vertices) => set({ draftVertices: vertices }),

  setMeasurePoints: (points) => set({ measurePoints: points }),

  setMeasureDistance: (d) => set({ measureDistance: d }),

  setSnapCursor: (point, kind = 'grid') => {
    const prev = get().snapCursor
    if (point === null) {
      if (prev !== null) set({ snapCursor: null })
      return
    }
    if (prev && prev[0] === point[0] && prev[1] === point[1] && get().snapKind === kind) return
    set({ snapCursor: point, snapKind: kind })
  },

  setCameraDistance: (d) => set({ cameraDistance: d }),

  requestCamera: (type) =>
    set({
      cameraCommand: { type, nonce: Date.now() },
      ...(type === 'top'
        ? { viewMode: 'planta' as const }
        : type === 'iso'
          ? { viewMode: '3d' as const }
          : type === 'corte'
            ? { viewMode: 'corte' as const }
            : {}),
    }),

  requestView: (dir) =>
    set({
      cameraCommand: { type: 'view', dir, frame: get().viewMode !== '3d', nonce: Date.now() },
      viewMode: '3d',
    }),

  openSection: (dir) => {
    // A section is for looking: drawing happens in planta and 3D.
    get().setActiveTool('select')
    set({ sectionDir: dir })
    get().requestCamera('corte')
  },

  toggleHiddenType: (type) => {
    const hidden = get().hiddenTypes
    set({
      hiddenTypes: hidden.includes(type) ? hidden.filter((t) => t !== type) : [...hidden, type],
    })
  },

  notify: (text) => {
    if (noticeTimer) clearTimeout(noticeTimer)
    set({ notice: { text, id: Date.now() } })
    noticeTimer = setTimeout(() => set({ notice: null }), 3200)
  },

  setElements: (elements, pushHistory = true) => {
    const prev = get().elements
    if (pushHistory) {
      historyManager.push({
        type: 'setElements',
        before: structuredClone(prev),
        after: structuredClone(elements),
      })
    }
    set({ elements, summary: recompute(elements, get().budget, get().levels) })
    get().touchAutosave()
  },

  addElement: (partial) => get().addElements([partial])[0],

  addElements: (partials, asIs) => {
    const { activeLevelId, levels, drawExisting } = get()
    /** The lot is always there: its services (limpeza…) are chosen in its own panel. */
    const propsOf = (p: NewElement) => {
      if (!drawExisting || asIs || p.props.existing || p.type === 'site') return p.props
      const parts = registry.get(p.type)?.parts?.(p as ElementRecord) ?? []
      return { ...p.props, existing: onlyFinishes(parts) }
    }
    const created: ElementRecord[] = partials.map((partial) => {
      const levelId =
        (partial.placement?.levelId && partial.placement.levelId !== ''
          ? partial.placement.levelId
          : null) ??
        activeLevelId ??
        levels[0]?.id ??
        ''
      return {
        id: partial.id ?? createId(),
        type: partial.type,
        name: partial.name,
        transform: partial.transform,
        props: propsOf(partial),
        relations: partial.relations,
        placement: {
          levelId,
          offset: partial.placement?.offset ?? 0,
        },
        meta: stampMeta(),
      }
    })
    get().setElements([...get().elements, ...created])
    const ids = created.map((e) => e.id)
    set({ selectedIds: ids.slice(0, 1) })
    return ids
  },

  updateElement: (id, patch) => {
    const next = get().elements.map((el) =>
      el.id === id
        ? {
            ...el,
            ...patch,
            props: patch.props ? { ...el.props, ...patch.props } : el.props,
            relations: patch.relations
              ? { ...el.relations, ...patch.relations }
              : el.relations,
            transform: patch.transform
              ? { ...el.transform, ...patch.transform }
              : el.transform,
            placement: patch.placement
              ? { ...el.placement, ...patch.placement }
              : el.placement,
            meta: touchMeta(el.meta),
          }
        : el,
    )
    get().setElements(next)
  },

  updateElementProps: (id, props) => {
    const el = get().elements.find((e) => e.id === id)
    const mod = el ? registry.get(el.type) : undefined
    const patch = el && mod?.adjustProps ? mod.adjustProps(el, props) : props
    get().updateElement(id, { props: patch })
    // "Última configuração": the next one drawn starts like this.
    const now = get().elements.find((e) => e.id === id)
    if (now) rememberProps(now, Object.keys(patch))
  },

  previewElementProps: (id, props) => {
    const next = get().elements.map((el) =>
      el.id === id ? { ...el, props: { ...el.props, ...props }, meta: touchMeta(el.meta) } : el,
    )
    get().setElements(next, false)
  },

  commitPreview: (before) => {
    historyManager.push({
      type: 'setElements',
      before,
      after: structuredClone(get().elements),
    })
  },

  updateElementPlacement: (id, placement) => {
    const el = get().elements.find((e) => e.id === id)
    if (!el) return
    get().updateElement(id, {
      placement: { ...el.placement, ...placement },
    })
  },

  deleteSelected: () => {
    const { selectedIds } = get()
    if (selectedIds.length === 0) return
    get().deleteElements(selectedIds)
  },

  deleteElements: (ids) => {
    const idSet = new Set(ids)
    for (const el of get().elements) {
      if (el.relations.hostId && idSet.has(el.relations.hostId)) {
        idSet.add(el.id)
      }
      if (el.relations.roomId && idSet.has(el.relations.roomId)) {
        idSet.add(el.id)
      }
      if (el.relations.parentId && idSet.has(el.relations.parentId)) {
        idSet.add(el.id)
      }
    }
    const next = get().elements.filter((el) => !idSet.has(el.id))
    get().setElements(next)
    set({ selectedIds: [] })
  },

  applyHistoryStep: (step) => {
    if (!step) return
    if ('underlayId' in step) {
      get().updateUnderlay(step.underlayId, { position: step.position })
      return
    }
    const { elements } = step
    set({ elements, summary: recompute(elements, get().budget, get().levels), selectedIds: [] })
    get().touchAutosave()
  },

  undo: () => {
    get().applyHistoryStep(historyManager.undo())
  },

  redo: () => {
    get().applyHistoryStep(historyManager.redo())
  },

  setBdi: (bdi) => {
    const budget = { ...get().budget, bdi: Math.max(0, Math.min(100, bdi)) }
    set({ budget, summary: recompute(get().elements, budget, get().levels) })
    get().touchAutosave()
  },

  setPriceOverride: (code, price) => {
    const priceOverrides = { ...get().budget.priceOverrides }
    const base = costCatalogService.findInsumo(code)?.price
    if (price == null || !Number.isFinite(price) || price < 0 || price === base) {
      delete priceOverrides[code]
    } else {
      priceOverrides[code] = price
    }
    const budget = { ...get().budget, priceOverrides }
    set({ budget, summary: recompute(get().elements, budget, get().levels) })
    get().touchAutosave()
  },

  recomputeSummary: () => set({ summary: recompute(get().elements, get().budget, get().levels) }),

  setCatalogoEmpresa: (idx) => {
    costCatalogService.setCatalogoEmpresa(idx)
    pricingCache = null
    set({ summary: recompute(get().elements, get().budget, get().levels) })
  },

  configureAutosave: () => {
    persistenceBridge.configure(
      async () => {
        // Snapshot synchronously so a flush during clearProject still saves the right data.
        const { project, elements, levels, budget, summary, underlays, viewRanges } = get()
        if (!project) return
        const next: Project = {
          meta: {
            ...project.meta,
            builtArea: summary.floorsArea,
            estimatedTotal: summary.estimatedTotal,
            updatedAt: Date.now(),
          },
          document: {
            version: project.document.version,
            elements: structuredClone(elements),
            levels: structuredClone(levels),
            budget: structuredClone(budget),
            underlays: structuredClone(underlays),
            viewRanges: structuredClone(viewRanges),
          },
        }
        await projectService.save(next)
        if (get().project?.meta.id === next.meta.id) set({ project: next })
      },
      (status) => set({ saveStatus: status }),
    )
  },

  touchAutosave: () => {
    if (!get().project) return
    persistenceBridge.schedule()
  },

  appearance: localStorage.getItem('quantifica.appearance') === 'cor' ? 'cor' : 'material',
  setAppearance: (mode) => {
    localStorage.setItem('quantifica.appearance', mode)
    set({ appearance: mode })
  },
  viewRanges: {},
  setViewRange: (levelId, range) => {
    set({ viewRanges: { ...get().viewRanges, [levelId]: range } })
    get().touchAutosave()
  },
  underlays: [],
  selectedUnderlayId: null,
  addUnderlay: (u) => {
    set({ underlays: [...get().underlays, u], selectedUnderlayId: u.id, selectedIds: [] })
    get().touchAutosave()
  },
  updateUnderlay: (id, patch) => {
    set({ underlays: get().underlays.map((u) => (u.id === id ? { ...u, ...patch } : u)) })
    get().touchAutosave()
  },
  commitUnderlayMove: (id, before) => {
    const after = get().underlays.find((u) => u.id === id)?.position
    if (after) historyManager.push({ type: 'moveUnderlay', id, before, after })
  },
  removeUnderlay: (id) => {
    set({
      underlays: get().underlays.filter((u) => u.id !== id),
      selectedUnderlayId: get().selectedUnderlayId === id ? null : get().selectedUnderlayId,
    })
    get().touchAutosave()
  },
  selectUnderlay: (id) => set({ selectedUnderlayId: id, ...(id ? { selectedIds: [] } : {}) }),

  updateMeta: (patch) => {
    const { project } = get()
    if (!project) return
    const next = {
      ...project,
      meta: { ...project.meta, ...patch, updatedAt: Date.now() },
    }
    set({ project: next })
    get().touchAutosave()
  },
}))

export function getHostOpenings(hostId: string): ElementRecord[] {
  return getByHost(useEditorStore.getState().elements, hostId)
}

/** Vertices the cursor can snap to on the active level, with the heights they are drawn at. */
export function getSnapCandidates(state: EditorState): SnapCandidate[] {
  const level = state.levels.find((l) => l.id === state.activeLevelId)
  const base = level?.elevation ?? 0
  const out: SnapCandidate[] = state.draftVertices.map((point) => ({ point, heights: [base] }))
  for (const el of state.elements) {
    if (el.placement.levelId !== state.activeLevelId) continue
    const y = base + (el.placement.offset ?? 0)
    if (el.type === 'wall') {
      const heights = [y, y + Number(el.props.height ?? 2.8)]
      const start = el.props.start as Vec2 | undefined
      const end = el.props.end as Vec2 | undefined
      if (start && end) {
        out.push({ point: start, heights }, { point: end, heights })
        out.push({ point: start, segmentTo: end, heights })
      }
    } else if (el.type === 'floor' || el.type === 'site') {
      const heights = [y, y + Number(el.props.thickness ?? 0.1)]
      for (const point of (el.props.vertices as Vec2[]) ?? []) out.push({ point, heights })
    } else if (el.type === 'beam') {
      const top = y + (level?.height ?? 3)
      const heights = [y, top]
      const start = el.props.start as Vec2 | undefined
      const end = el.props.end as Vec2 | undefined
      if (start && end) {
        out.push({ point: start, heights }, { point: end, heights })
        out.push({ point: start, segmentTo: end, heights })
      }
    } else if (el.type === 'slab') {
      const heights = [y, y + (level?.height ?? 3)]
      for (const point of (el.props.vertices as Vec2[]) ?? []) out.push({ point, heights })
    } else if (el.type === 'column' || el.type === 'footing') {
      const point = el.props.position as Vec2 | undefined
      const top = el.type === 'column' ? y + Number(el.props.height ?? 3) : y
      if (point) out.push({ point, heights: [y, top] })
    }
  }
  return out
}

export { MAX_LEVELS }
