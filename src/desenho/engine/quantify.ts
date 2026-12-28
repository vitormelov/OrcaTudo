import { registry } from '@/engine/registry'
import { fullyExisting, structureExists } from '@/engine/existing'
import type { ElementModule, QuantifyContext } from '@/engine/types'
import type {
  CostItem,
  ElementRecord,
  Level,
  ModelAlert,
  QuantityLineItem,
  QuantitySummary,
  RuleResult,
} from '@/types'

export function getRelated(elements: ElementRecord[], elementId: string): ElementRecord[] {
  return elements.filter(
    (el) => el.relations.parentId === elementId || el.relations.roomId === elementId,
  )
}

export function getByHost(elements: ElementRecord[], hostId: string): ElementRecord[] {
  return elements.filter((el) => el.relations.hostId === hostId)
}

/** Services of one element; nothing when it is all there already. */
export function quantifyElement(mod: ElementModule, el: ElementRecord, ctx: QuantifyContext): QuantityLineItem[] {
  return fullyExisting(el) ? [] : mod.quantify(el, ctx)
}

export function quantifyAll(
  elements: ElementRecord[],
  catalog: CostItem[],
  bdiPercent = 0,
  levels: Level[] = [],
  disabledRules: string[] = [],
): QuantitySummary {
  const lineItems: QuantityLineItem[] = []
  const ctx: QuantifyContext = {
    elements,
    catalog,
    levels,
    getRelated: (id: string) => getRelated(elements, id),
    getByHost: (id: string) => getByHost(elements, id),
  }

  // 1. What each drawn element is made of.
  for (const element of elements) {
    const mod = registry.get(element.type)
    if (!mod) continue
    try {
      const items = quantifyElement(mod, element, ctx)
      lineItems.push(...items)
    } catch (err) {
      console.warn(`[quantify] Failed for ${element.id}`, err)
    }
  }

  // 2. What the model implies (excavation, shoring, tapume…). Disabled rules are still
  //    evaluated so the Assistente can show what switching them back on would cost.
  const disabled = new Set(disabledRules)
  const rules: RuleResult[] = []
  for (const rule of registry.rules()) {
    let lines: QuantityLineItem[] = []
    try {
      lines = rule.apply(ctx).map((l) => ({ ...l, ruleId: rule.id }))
    } catch (err) {
      console.warn(`[quantify] Rule ${rule.id} failed`, err)
    }
    const enabled = !disabled.has(rule.id)
    if (enabled) lineItems.push(...lines)
    rules.push({
      id: rule.id,
      title: rule.title,
      why: rule.why,
      trigger: rule.trigger,
      pkg: rule.pkg,
      enabled,
      lines: lines.length,
      total: round2(lines.reduce((a, l) => a + l.subtotal, 0)),
    })
  }

  const alerts: ModelAlert[] = []
  for (const check of registry.checks()) {
    try {
      alerts.push(...check(ctx))
    } catch (err) {
      console.warn('[quantify] Check failed', err)
    }
  }

  const floorsArea = sumCategory(lineItems, 'piso', 'm²')
  const wallsArea = sumCategory(lineItems, 'parede', 'm²')
  const ceilingsArea = sumCategory(lineItems, 'forro', 'm²')
  const skirtingLength = sumCategory(lineItems, 'rodapé', 'm')
  const directTotal = round2(lineItems.reduce((acc, item) => acc + item.subtotal, 0))
  const bdiValue = round2(directTotal * (Math.max(0, bdiPercent) / 100))
  const doorsCount = elements.filter((e) => e.type === 'door' && !structureExists(e)).length
  const windowsCount = elements.filter((e) => e.type === 'window' && !structureExists(e)).length

  return {
    floorsArea,
    wallsArea,
    ceilingsArea,
    skirtingLength,
    doorsCount,
    windowsCount,
    directTotal,
    bdiValue,
    estimatedTotal: round2(directTotal + bdiValue),
    lineItems,
    rules,
    alerts,
  }
}

/** Attaches the plain-words explanation shown next to a deduced service. */
export function because(item: QuantityLineItem | null, reason: string): QuantityLineItem | null {
  return item ? { ...item, reason } : null
}

/** Only primary lines count, so finishes applied over the same area aren't summed twice. */
function sumCategory(items: QuantityLineItem[], category: string, unit: string): number {
  return items
    .filter((i) => i.primary && i.category === category && i.unit === unit)
    .reduce((acc, i) => acc + i.quantity, 0)
}

export function findCatalogItem(catalog: CostItem[], code: string): CostItem | undefined {
  return catalog.find((c) => c.code === code)
}

/** Drops null lines (missing catalog code or zero quantity). */
/** Marks the line that measures the element (e.g. masonry net area, floor finish area). */
export function primaryLine(item: QuantityLineItem | null): QuantityLineItem | null {
  return item ? { ...item, primary: true } : null
}

export function compactLines(items: (QuantityLineItem | null)[]): QuantityLineItem[] {
  return items.filter((i): i is QuantityLineItem => i !== null)
}

export function lineFromCatalog(
  catalog: CostItem[],
  code: string,
  quantity: number,
  category: string,
  elementId?: string,
  elementType?: string,
): QuantityLineItem | null {
  const item = findCatalogItem(catalog, code)
  if (!item || quantity <= 0) return null
  return {
    code: item.code,
    description: item.description,
    origin: item.origin,
    unit: item.unit,
    unitPrice: item.unitPrice,
    basePrice: item.basePrice ?? item.unitPrice,
    quantity: round4(quantity),
    subtotal: round2(quantity * item.unitPrice),
    category,
    elementId,
    elementType,
  }
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

function round4(n: number) {
  return Math.round(n * 10000) / 10000
}
