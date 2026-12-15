import type { ElementRecord, Vec2 } from '@/types'
import { createId, stampMeta } from '@/utils/id'

/*
 * Older projects kept the tapume inside the terreno (height, sides switched off, a count
 * of portões, portões/portas hosted on a side of the lot). Now the tapume is drawn on its
 * own: turn each lot side that had tapume into a tapume stretch, move its portões/portas
 * onto that stretch and turn the old portão count into real portões. Pure data, runs once
 * per terreno (marked with `tapumeMigrated`).
 */
export function migrateSiteTapume(elements: ElementRecord[]): ElementRecord[] {
  const sites = elements.filter((e) => e.type === 'site' && !e.props.tapumeMigrated)
  if (sites.length === 0) return elements
  const added: ElementRecord[] = []
  const rehost = new Map<string, ElementRecord | null>()
  let n = elements.filter((e) => e.type === 'tapume').length
  const siteIds = new Set(sites.map((s) => s.id))

  for (const site of sites) {
    const v = (site.props.vertices as Vec2[]) ?? []
    const off = Array.isArray(site.props.tapumeOff) ? (site.props.tapumeOff as number[]) : []
    const height = Number(site.props.tapumeHeight ?? 2.2)
    const bySide = new Map<number, ElementRecord>()
    v.forEach((a, i) => {
      if (off.includes(i) || v.length < 3) return
      const b = v[(i + 1) % v.length]
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.1) return
      const t: ElementRecord = {
        id: createId(),
        type: 'tapume',
        name: `Tapume ${++n}`,
        transform: site.transform,
        props: { start: a, end: b, height, material: 'compensado' },
        relations: {},
        placement: { ...site.placement },
        meta: stampMeta(),
      }
      bySide.set(i, t)
      added.push(t)
    })
    const drawn = elements.filter((e) => e.type === 'tapumeOpening' && e.relations.hostId === site.id)
    for (const o of drawn) {
      const t = bySide.get(Math.round(Number(o.props.side ?? 0)))
      rehost.set(o.id, t ? { ...o, props: { ...o.props, side: 0 }, relations: { ...o.relations, hostId: t.id } } : null)
    }
    // The old "portões no tapume" count: real portões in the middle of the longest stretches.
    const gates = drawn.length > 0 ? 0 : Math.max(0, Math.round(Number(site.props.gates ?? 1)))
    const longest = [...bySide.values()].sort((x, y) => len(y) - len(x))
    for (let g = 0; g < gates && g < longest.length; g++) {
      const t = longest[g]
      if (len(t) < 4) continue
      added.push({
        id: createId(),
        type: 'tapumeOpening',
        name: g === 0 ? 'Portão' : `Portão ${g + 1}`,
        transform: site.transform,
        props: { kind: 'portao', side: 0, at: Number((len(t) / 2).toFixed(2)), width: 4 },
        relations: { hostId: t.id },
        placement: { ...site.placement },
        meta: stampMeta(),
      })
    }
  }

  const kept = elements.flatMap((e) => {
    if (siteIds.has(e.id)) {
      const props: Record<string, unknown> = { ...e.props, tapumeMigrated: true }
      delete props.tapumeOff
      delete props.gates
      delete props.tapumeHeight
      return [{ ...e, props }]
    }
    if (rehost.has(e.id)) {
      const r = rehost.get(e.id)
      return r ? [r] : []
    }
    return [e]
  })
  return [...kept, ...added]
}

function len(t: ElementRecord) {
  const a = t.props.start as Vec2
  const b = t.props.end as Vec2
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}
