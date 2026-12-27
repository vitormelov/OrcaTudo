import { COMPOSICOES as SERVICOS } from '@/data/costCatalog'
import { CUSTOS_REFERENCIA, INSUMOS_REFERENCIA as INSUMOS, type FonteCusto } from '@/data/custosReferencia'
import type { BudgetSettings, Composicao, CostItem, Insumo } from '@/types'
import {
  insumosDaComposicao,
  resolverServico,
  tipoDoInsumo,
  type CatalogoIndexado,
  type Resolucao,
} from '@/sync/catalogoEmpresa'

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
  /**
   * Dentro do Orça Obra: a composição da empresa que cada serviço do desenho usa.
   * Serviço sem composição no catálogo fica com o custo de referência (SEINFRA ou estimativa).
   */
  resolucoes?: Map<string, Resolucao>
}

export interface BreakdownRow {
  insumo: PricedInsumo
  coef: number
  /** coef × composition quantity */
  quantity: number
  total: number
}

const ORIGEM_DA_FONTE: Record<FonteCusto, string> = {
  seinfra: 'SEINFRA',
  insumos_seinfra: 'Insumos SEINFRA',
  estimativa: 'Estimativa',
}

/** De onde vem o custo de um serviço que a empresa ainda não tem no catálogo. */
export function fonteDoCusto(code: string): FonteCusto {
  return CUSTOS_REFERENCIA[code]?.fonte ?? 'estimativa'
}

/** Serviços do desenho com os insumos e preços de referência (SEINFRA, ou estimativa). */
const COMPOSICOES: Composicao[] = SERVICOS.map((s) => ({
  ...s,
  origin: ORIGEM_DA_FONTE[fonteDoCusto(s.code)],
  items: CUSTOS_REFERENCIA[s.code]?.items ?? [],
}))

const insumoByCode = new Map(INSUMOS.map((i) => [i.code, i]))

/** Catálogo da empresa (Orça Obra), quando o editor roda dentro dele. */
let empresa: CatalogoIndexado | null = null

function unitPriceOf(comp: Composicao, insumos: Map<string, { price: number }>): number {
  return comp.items.reduce((acc, it) => acc + it.coef * (insumos.get(it.insumo)?.price ?? 0), 0)
}

/** Custos do desenho: catálogo da empresa e, sem ele, a referência SEINFRA */
export const costCatalogService = {
  /** Passa a precificar pelo catálogo da empresa (ou volta à referência com null). */
  setCatalogoEmpresa(idx: CatalogoIndexado | null) {
    empresa = idx
  },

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
    const composicoes = new Map(COMPOSICOES.map((c) => [c.code, c]))
    if (!empresa) return { insumos, composicoes, items }

    // Serviço com composição no catálogo da empresa: custa o que ela custa hoje.
    const resolucoes = new Map<string, Resolucao>()
    const daEmpresa = items.map((it) => {
      const r = resolverServico(it.code, empresa!)
      resolucoes.set(it.code, r)
      if (!r.composicao) return it
      const preco = r.custoUnitario * r.fator
      return { ...it, origin: r.codigo || 'Empresa', unitPrice: preco, basePrice: preco }
    })
    return { insumos, composicoes, items: daEmpresa, resolucoes }
  },

  /** Insumos consumed by `quantity` units of a composition. */
  breakdown(code: string, quantity: number, catalog: PricedCatalog): BreakdownRow[] {
    const r = catalog.resolucoes?.get(code)
    if (r?.composicao && empresa) {
      return insumosDaComposicao(r.composicao, empresa.insumosPorId).map(({ insumo, quantidade }) => {
        const price = Number(insumo.precoUnitario) || 0
        const coef = quantidade * r.fator
        const q = coef * quantity
        return {
          insumo: {
            code: insumo.codigo || insumo.id,
            description: insumo.nome,
            unit: insumo.unidade,
            type: tipoDoInsumo(insumo.categoria),
            price,
            basePrice: price,
            overridden: false,
          },
          coef,
          quantity: q,
          total: q * price,
        }
      })
    }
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
