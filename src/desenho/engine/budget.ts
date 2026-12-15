import { CATEGORIES, CATEGORY_LABELS, INSUMO_TYPE_LABELS, PACKAGE_LABELS } from '@/data/costCatalog'
import { costCatalogService, type PricedCatalog, type PricedInsumo } from '@/services/costCatalog'
import type { PackageId, QuantityLineItem, QuantitySummary } from '@/types'

export interface BudgetGroup {
  category: string
  label: string
  items: QuantityLineItem[]
  subtotal: number
}

export interface PackageGroup {
  pkg: PackageId
  label: string
  categories: BudgetGroup[]
  subtotal: number
}

export interface InsumoTotal {
  insumo: PricedInsumo
  quantity: number
  total: number
  /** Share of the direct cost, 0–1 */
  share: number
  /** Cumulative share in descending-total order (curva ABC) */
  cumulative: number
}

const categoryPkg = new Map(CATEGORIES.map((c) => [c.id, c.pkg]))
const categoryOrder = CATEGORIES.map((c) => c.id)

export function packageOfCategory(category: string): PackageId {
  return categoryPkg.get(category) ?? 'arquitetura'
}

/** Aggregates line items by category → catalog code, in budget order. */
export function groupBudget(lineItems: QuantityLineItem[]): BudgetGroup[] {
  const groups = new Map<string, Map<string, QuantityLineItem>>()
  for (const item of lineItems) {
    const byCode = groups.get(item.category) ?? new Map<string, QuantityLineItem>()
    const existing = byCode.get(item.code)
    if (existing) {
      existing.quantity += item.quantity
      existing.subtotal += item.subtotal
      if (existing.reason !== item.reason) existing.reason = undefined
    } else {
      byCode.set(item.code, { ...item, elementId: undefined })
    }
    groups.set(item.category, byCode)
  }

  return Array.from(groups.entries())
    .map(([category, byCode]) => {
      const items = Array.from(byCode.values())
        .map((i) => ({ ...i, quantity: round(i.quantity, 4), subtotal: round(i.subtotal, 2) }))
        .sort((a, b) => a.code.localeCompare(b.code))
      return {
        category,
        label: CATEGORY_LABELS[category] ?? category,
        items,
        subtotal: round(items.reduce((acc, i) => acc + i.subtotal, 0), 2),
      }
    })
    .sort((a, b) => rank(a.category) - rank(b.category))
}

/** Package → category → composition, in construction order (terreno, estrutural, arquitetura). */
export function groupByPackage(lineItems: QuantityLineItem[]): PackageGroup[] {
  const pkgs: PackageId[] = ['terreno', 'terraplenagem', 'estrutural', 'arquitetura', 'instalacoes']
  return pkgs
    .map((pkg) => {
      const categories = groupBudget(lineItems.filter((i) => packageOfCategory(i.category) === pkg))
      return {
        pkg,
        label: PACKAGE_LABELS[pkg],
        categories,
        subtotal: round(categories.reduce((a, g) => a + g.subtotal, 0), 2),
      }
    })
    .filter((g) => g.categories.length > 0)
}

/** Every insumo consumed by the line items, summed, most expensive first (curva ABC). */
export function aggregateInsumos(lineItems: QuantityLineItem[], catalog: PricedCatalog): InsumoTotal[] {
  const totals = new Map<string, { insumo: PricedInsumo; quantity: number; total: number }>()
  for (const line of lineItems) {
    for (const row of costCatalogService.breakdown(line.code, line.quantity, catalog)) {
      const t = totals.get(row.insumo.code) ?? { insumo: row.insumo, quantity: 0, total: 0 }
      t.quantity += row.quantity
      t.total += row.total
      totals.set(row.insumo.code, t)
    }
  }
  const list = Array.from(totals.values()).sort((a, b) => b.total - a.total)
  const sum = list.reduce((a, t) => a + t.total, 0) || 1
  let cumulative = 0
  return list.map((t) => {
    cumulative += t.total / sum
    return { ...t, share: t.total / sum, cumulative }
  })
}

function rank(key: string) {
  const i = categoryOrder.indexOf(key)
  return i === -1 ? categoryOrder.length : i
}

function round(n: number, digits: number) {
  const f = 10 ** digits
  return Math.round(n * f) / f
}

const num = (n: number, digits = 2) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false })
const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
const toCsv = (rows: string[][]) => '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n')

/** Semicolon CSV with comma decimals and BOM — opens correctly in Excel pt-BR. */
export function budgetToCsv(groups: PackageGroup[], summary: QuantitySummary, bdi: number): string {
  const rows: string[][] = [
    ['Pacote', 'Categoria', 'Código', 'Descrição', 'Origem', 'Unidade', 'Quantidade', 'Preço unitário (R$)', 'Subtotal (R$)'],
  ]
  for (const p of groups) {
    for (const g of p.categories) {
      for (const i of g.items) {
        rows.push([p.label, g.label, i.code, i.description, i.origin, i.unit, num(i.quantity, 3), num(i.unitPrice), num(i.subtotal)])
      }
    }
  }
  rows.push([])
  for (const p of groups) rows.push(['', '', '', `Subtotal ${p.label}`, '', '', '', '', num(p.subtotal)])
  rows.push(['', '', '', 'Custo direto', '', '', '', '', num(summary.directTotal)])
  rows.push(['', '', '', `BDI (${num(bdi)}%)`, '', '', '', '', num(summary.bdiValue)])
  rows.push(['', '', '', 'Total', '', '', '', '', num(summary.estimatedTotal)])
  return toCsv(rows)
}

export function insumosToCsv(list: InsumoTotal[]): string {
  const rows: string[][] = [
    ['Código', 'Insumo', 'Tipo', 'Unidade', 'Quantidade', 'Preço (R$)', 'Total (R$)', '%', '% acumulado'],
  ]
  for (const t of list) {
    rows.push([
      t.insumo.code,
      t.insumo.description,
      INSUMO_TYPE_LABELS[t.insumo.type],
      t.insumo.unit,
      num(t.quantity, 3),
      num(t.insumo.price),
      num(t.total),
      num(t.share * 100),
      num(t.cumulative * 100),
    ])
  }
  return toCsv(rows)
}

export function downloadText(filename: string, content: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function slugify(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase() || 'projeto'
  )
}
