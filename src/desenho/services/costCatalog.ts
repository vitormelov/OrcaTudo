import { COMPOSICOES, INSUMOS } from '@/data/costCatalog'
import type { BudgetSettings, Composicao, CostItem, Insumo } from '@/types'

export interface PricedInsumo extends Insumo {
  /** Catalog price before the project override */
  basePrice: number
  overridden: boolean
}

/** Catalog priced for one project: insumo overrides applied, compositions rolled up. */
export interface PricedCatalog {
  insumos: Map<string, PricedInsumo>
  composicoes: Map<string, Composicao>
  /** Compositions as priced items — what quantity lines reference */
  items: CostItem[]
}

export interface BreakdownRow {
  insumo: PricedInsumo
  coef: number
  /** coef × composition quantity */
  quantity: number
  total: number
}

const insumoByCode = new Map(INSUMOS.map((i) => [i.code, i]))

function unitPriceOf(comp: Composicao, insumos: Map<string, { price: number }>): number {
  return comp.items.reduce((acc, it) => acc + it.coef * (insumos.get(it.insumo)?.price ?? 0), 0)
}

/** Serviço de catálogo — hoje seed local; depois conecta à SEINFRA/SINAPI */
export const costCatalogService = {
  findInsumo(code: string): Insumo | undefined {
    return insumoByCode.get(code)
  },

  priced(budget?: BudgetSettings): PricedCatalog {
    const overrides = budget?.priceOverrides ?? {}
    const insumos = new Map<string, PricedInsumo>()
    for (const i of INSUMOS) {
      const o = overrides[i.code]
      const overridden = o != null && Number.isFinite(o)
      insumos.set(i.code, { ...i, price: overridden ? o : i.price, basePrice: i.price, overridden })
    }
    const baseInsumos = new Map(INSUMOS.map((i) => [i.code, i]))
    const items: CostItem[] = COMPOSICOES.map((comp) => ({
      code: comp.code,
      description: comp.description,
      origin: comp.origin,
      unit: comp.unit,
      unitPrice: unitPriceOf(comp, insumos),
      basePrice: unitPriceOf(comp, baseInsumos),
    }))
    return { insumos, composicoes: new Map(COMPOSICOES.map((c) => [c.code, c])), items }
  },

  /** Insumos consumed by `quantity` units of a composition. */
  breakdown(code: string, quantity: number, catalog: PricedCatalog): BreakdownRow[] {
    const comp = catalog.composicoes.get(code)
    if (!comp) return []
    return comp.items.flatMap((it) => {
      const insumo = catalog.insumos.get(it.insumo)
      if (!insumo) return []
      const q = it.coef * quantity
      return [{ insumo, coef: it.coef, quantity: q, total: q * insumo.price }]
    })
  },

  /** Drop overrides that no longer point at an insumo (e.g. old composition-level ones). */
  sanitizeOverrides(overrides: Record<string, number>): Record<string, number> {
    return Object.fromEntries(Object.entries(overrides).filter(([code]) => insumoByCode.has(code)))
  },
}
