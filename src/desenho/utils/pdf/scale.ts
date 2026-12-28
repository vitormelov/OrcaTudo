import { isDict, type PdfObjects } from './objects.ts'

/** PDF points per meter of paper (1 pt = 1/72 in). */
export const POINTS_PER_METER = 72 / 0.0254
/** 1:N ↔ real meters per point of paper. */
export const metersPerPoint = (scale: number) => scale / POINTS_PER_METER
export const scaleOf = (mpp: number) => mpp * POINTS_PER_METER

const UNIT_METERS: Record<string, number> = { m: 1, mt: 1, cm: 0.01, mm: 0.001, km: 1000, in: 0.0254, '"': 0.0254, ft: 0.3048, "'": 0.3048, yd: 0.9144 }
/** Scales used in construction drawings. */
const USUAL = [5, 10, 20, 25, 50, 75, 100, 125, 150, 175, 200, 250, 300, 400, 500, 750, 1000, 2000]

/** A view of the sheet with its own scale, as written by the CAD program. */
export interface Viewport {
  /** Drawing units per point */
  units: number
  /** Meters per drawing unit; null when the program left the unit blank (AutoCAD does) */
  meters: number | null
  /** Share of the page it takes (0–1) */
  share: number
}

/** The page's /VP entries: written by AutoCAD, Civil 3D, Bluebeam and others. */
export async function readViewports(objects: PdfObjects, pageObject: number, userUnit = 1): Promise<Viewport[]> {
  const page = await objects.get(pageObject)
  if (!isDict(page)) return []
  const list = await objects.resolve(page.VP)
  if (!Array.isArray(list)) return []
  const out: (Viewport & { area: number })[] = []
  for (const item of list) {
    const vp = await objects.resolve(item)
    if (!isDict(vp)) continue
    const measure = await objects.resolve(vp.Measure)
    const box = await objects.resolve(vp.BBox)
    if (!isDict(measure) || measure.Subtype === '/GEO' || !Array.isArray(box)) continue
    const x = await objects.resolve(measure.X)
    const format = Array.isArray(x) ? await objects.resolve(x[0]) : null
    if (!isDict(format) || typeof format.C !== 'number' || !(format.C > 0)) continue
    const unit = typeof format.U === 'string' ? format.U.trim().toLowerCase() : ''
    const [x0, y0, x1, y1] = box.map(Number)
    out.push({ units: format.C / userUnit, meters: UNIT_METERS[unit] ?? null, share: 0, area: Math.abs((x1 - x0) * (y1 - y0)) })
  }
  const biggest = Math.max(...out.map((v) => v.area), 1)
  // The first one is usually the sheet itself (whole page, in paper units): not a view.
  const views = out.length > 1 ? out.filter((v) => v.area < biggest * 0.999) : out
  const total = biggest
  return (views.length ? views : out).map((v) => ({ units: v.units, meters: v.meters, share: v.area / total })).sort((a, b) => b.share - a.share)
}

/** A text of the page, in page points. */
export interface PageText {
  str: string
  /** Middle of the text */
  x: number
  y: number
  /** Direction of writing, radians */
  angle: number
  height: number
}

/** Scales written on the sheet ("ESCALA 1:50", "Esc.: 1/100"), the most repeated first. */
export function writtenScales(texts: PageText[]): number[] {
  const count = new Map<number, number>()
  // Neighbours joined: the label and the number are often separate texts.
  const all = texts.map((t) => t.str).join(' ')
  const re = /(esc(?:ala)?\.?[^0-9]{0,12})?\b1\s*([:/])\s*(\d{1,4})(?![\d/.,])/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(all))) {
    const n = Number(m[3])
    // "1/20" alone may be a fraction or a sheet number: it needs the word "escala".
    if (!USUAL.includes(n) || (m[2] === '/' && !m[1])) continue
    count.set(n, (count.get(n) ?? 0) + (m[1] ? 2 : 1))
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n)
}

interface Reading {
  /** Meters per point this dimension implies */
  mpp: number
  meters: number
  length: number
  text: number
}

/** Meters a dimension text may mean. Whole numbers without unit can be cm or mm. */
export function dimensionMeters(str: string): number[] {
  const m = /^[(~≈]?\s*(\d{1,3}(?:[.,]\d{3})+|\d{1,6}(?:[.,]\d{1,3})?|[.,]\d{1,3})\s*(mm|cm|m)?\s*\)?$/i.exec(str.trim())
  if (!m) return []
  const unit = m[2]?.toLowerCase()
  const v = Number(m[1].replace(',', '.'))
  if (!(v > 0)) return []
  if (unit) return [v * UNIT_METERS[unit]]
  if (/[.,]/.test(m[1])) return [v]
  // One or two digits are nearly always axis, room or step numbers.
  return m[1].length >= 3 || (v >= 10 && v % 5 === 0) ? [v * 0.01, v * 0.001] : []
}

/**
 * Dimension lines often run past the extension lines on both sides. What they measure is the
 * distance between the outermost lines that cross them, when the overshoot is the same at
 * both ends.
 */
function trimToTicks(positions: Float32Array, kinds: Uint8Array, lines: number[]): Map<number, number> {
  const CELL = 16
  const REACH = 12
  const key = (x: number, y: number) => Math.floor(x / CELL) * 100003 + Math.floor(y / CELL)
  const near = new Map<number, Set<number>>()
  for (const o of lines)
    for (const e of [0, 2])
      for (const dx of [-REACH, 0, REACH])
        for (const dy of [-REACH, 0, REACH]) near.set(key(positions[o + e] + dx, positions[o + e + 1] + dy), new Set())
  for (let i = 0; i < kinds.length; i++) {
    if (kinds[i] === 2) continue
    const o = i * 4
    const dx = positions[o + 2] - positions[o]
    const dy = positions[o + 3] - positions[o + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6))
    for (let k = 0; k <= n; k++) near.get(key(positions[o] + (dx * k) / n, positions[o + 1] + (dy * k) / n))?.add(o)
  }
  const out = new Map<number, number>()
  for (const o of lines) {
    const [x, y] = [positions[o], positions[o + 1]]
    const len = Math.hypot(positions[o + 2] - x, positions[o + 3] - y)
    const ux = (positions[o + 2] - x) / len
    const uy = (positions[o + 3] - y) / len
    const max = Math.min(REACH, len * 0.3)
    let first = Infinity
    let last = -Infinity
    for (const e of [0, 2])
      for (const dx of [-REACH, 0, REACH])
        for (const dy of [-REACH, 0, REACH])
          for (const q of near.get(key(positions[o + e] + dx, positions[o + e + 1] + dy)) ?? []) {
            const [ax, ay] = [positions[q] - x, positions[q + 1] - y]
            const [bx, by] = [positions[q + 2] - x, positions[q + 3] - y]
            // Distance of each end to the line; only lines that really cross it count.
            const da = ax * uy - ay * ux
            const db = bx * uy - by * ux
            const size = Math.hypot(bx - ax, by - ay)
            if (Math.abs(da - db) < size * 0.3 || size < 1 || Math.min(da, db) > 0.15 || Math.max(da, db) < -0.15) continue
            const t = da / (da - db)
            const at = (ax + (bx - ax) * t) * ux + (ay + (by - ay) * t) * uy
            if (at < -0.3 || at > len + 0.3) continue
            if (at < first) first = at
            if (at > last) last = at
          }
    const [a, b] = [first, len - last]
    if (a > 0.15 && a < max && Math.abs(a - b) < 0.15) out.set(o, last - first)
  }
  return out
}

export interface DimensionScale {
  mpp: number
  /** How many dimensions of the drawing agree with it */
  count: number
  /** Weight in the election (different values count more than repeated ones) */
  votes: number
}

/**
 * Scale from the drawing's own dimensions: each dimension text is written over the middle of
 * the line it measures, so value ÷ line length gives the scale. The many texts that agree
 * with each other are the dimensions; whatever else got matched is scattered and loses.
 */
export function scaleFromDimensions(texts: PageText[], positions: Float32Array, kinds: Uint8Array, hints: number[] = []): DimensionScale[] {
  const CELL = 24
  const wanted = texts.map((t, i) => ({ t, i, values: dimensionMeters(t.str) })).filter((w) => w.values.length)
  if (!wanted.length) return []
  // Only the cells near a number matter: big plans have hundreds of thousands of lines.
  const cells = new Map<string, number[]>()
  const reach = (h: number) => Math.max(5, h * 2.2)
  for (const { t } of wanted) {
    const r = reach(t.height)
    for (let cx = Math.floor((t.x - r) / CELL); cx <= Math.floor((t.x + r) / CELL); cx++)
      for (let cy = Math.floor((t.y - r) / CELL); cy <= Math.floor((t.y + r) / CELL); cy++) cells.set(`${cx},${cy}`, [])
  }
  for (let i = 0; i < kinds.length; i++) {
    if (kinds[i] !== 0 && kinds[i] !== 3) continue
    const o = i * 4
    const l = Math.abs(positions[o] - positions[o + 2]) + Math.abs(positions[o + 1] - positions[o + 3])
    if (l < 4) continue
    cells.get(`${Math.floor((positions[o] + positions[o + 2]) / 2 / CELL)},${Math.floor((positions[o + 1] + positions[o + 3]) / 2 / CELL)}`)?.push(o)
  }
  const found: (Reading & { o: number })[] = []
  for (const { t, i, values } of wanted) {
    const r = reach(t.height)
    const ux = Math.cos(t.angle)
    const uy = Math.sin(t.angle)
    const seen = new Set<string>()
    for (let cx = Math.floor((t.x - r) / CELL); cx <= Math.floor((t.x + r) / CELL); cx++)
      for (let cy = Math.floor((t.y - r) / CELL); cy <= Math.floor((t.y + r) / CELL); cy++)
        for (const o of cells.get(`${cx},${cy}`) ?? []) {
          const dx = positions[o + 2] - positions[o]
          const dy = positions[o + 3] - positions[o + 1]
          const length = Math.hypot(dx, dy)
          if (Math.abs(dx * uy - dy * ux) > length * 0.02) continue
          const mx = (positions[o] + positions[o + 2]) / 2 - t.x
          const my = (positions[o + 1] + positions[o + 3]) / 2 - t.y
          if (Math.abs(mx * ux + my * uy) > Math.max(1.5, t.height * 0.5) || Math.abs(mx * uy - my * ux) > r) continue
          const key = length.toFixed(2)
          if (seen.has(key)) continue
          seen.add(key)
          for (const meters of values) found.push({ mpp: meters / length, meters, length, text: i, o })
        }
  }
  const measured = trimToTicks(positions, kinds, [...new Set(found.map((r) => r.o))])
  const readings: Reading[] = found.map((r) => {
    const length = measured.get(r.o) ?? r.length
    return { mpp: r.meters / length, meters: r.meters, length, text: r.text }
  })
  // Votes on a logarithmic ruler: 1% apart is the same scale. Different values agreeing say
  // much more than one value repeated (whose line may overshoot its ticks every time).
  const weigh = (list: Reading[]) => {
    const values = new Set(list.map((r) => r.meters.toFixed(3))).size
    const count = new Set(list.map((r) => r.text)).size
    return values < 2 ? count * 0.2 : values + (count - values) * 0.2
  }
  readings.sort((a, b) => a.mpp - b.mpp)
  const groups: DimensionScale[] = []
  let j = 0
  let best: { from: number; to: number; votes: number }[] = []
  for (let i = 0; i < readings.length; i++) {
    if (j < i) j = i
    while (j + 1 < readings.length && readings[j + 1].mpp <= readings[i].mpp * 1.012) j++
    const n = scaleOf(readings[i].mpp)
    if (n < 4 || n > 5000) continue
    best.push({ from: i, to: j, votes: weigh(readings.slice(i, j + 1)) })
  }
  best.sort((a, b) => b.votes - a.votes)
  best = best.filter((b) => b.votes >= 2).slice(0, 400)
  for (const b of best) {
    const inRange = readings.slice(b.from, b.to + 1)
    // Long dimensions weigh more: rounding to 1 cm hardly affects them.
    let mpp = inRange.reduce((s, r) => s + r.meters, 0) / inRange.reduce((s, r) => s + r.length, 0)
    const close = inRange.filter((r) => Math.abs(r.mpp / mpp - 1) < 0.004 || Math.abs(r.meters - r.length * mpp) < 0.006)
    if (close.length >= 3) mpp = close.reduce((s, r) => s + r.meters, 0) / close.reduce((s, r) => s + r.length, 0)
    if (!groups.some((g) => Math.abs(g.mpp / mpp - 1) < 0.02)) groups.push({ mpp, votes: b.votes, count: new Set(inRange.map((r) => r.text)).size })
  }
  // cm or mm? The same dimensions vote for both: the usual drawing scale decides.
  const likely = (g: DimensionScale) => {
    const n = scaleOf(g.mpp)
    return (hints.some((h) => Math.abs(n / h - 1) < 0.05) ? 4 : 0) + (n >= 18 && n <= 550 ? 2 : 0)
  }
  const top = groups[0]?.votes ?? 0
  return groups
    .filter((g) => g.votes >= top * 0.25)
    .sort((a, b) => {
      const tie = Math.abs(a.votes - b.votes) <= Math.max(a.votes, b.votes) * 0.1
      return (tie ? likely(b) - likely(a) : 0) || b.votes - a.votes
    })
}

export interface DetectedScale {
  metersPerPoint: number
  /** Where it came from: written by the CAD program, the drawing's dimensions, or the sheet's text */
  source: 'arquivo' | 'cotas' | 'texto'
  /** Dimensions of the drawing that confirm it */
  checked: number
  /** Scale written on the sheet, when it is not the real one (print fitted to the paper) */
  written?: number
  /** Other views of the page have other scales (details) */
  others: number[]
  /** False: a guess to be checked by clicking a known dimension */
  sure: boolean
}

/** 1:99.97 measured from rounded dimensions is a 1:100 sheet. */
export function snapUsual(mpp: number, tolerance: number) {
  const n = scaleOf(mpp)
  const hit = USUAL.find((u) => Math.abs(n / u - 1) < tolerance)
  return hit ? metersPerPoint(hit) : mpp
}

/** Puts the three sources together; null when the page says nothing about its scale. */
export function decideScale(viewports: Viewport[], dims: DimensionScale[], written: number[]): DetectedScale | null {
  const same = (a: number, b: number, t = 0.012) => Math.abs(a / b - 1) < t
  const others = (mpp: number, list: number[]) => [...new Set(list.filter((v) => !same(v, mpp, 0.02)).map((v) => Math.round(scaleOf(v))))]
  const confirm = (mpp: number) => dims.find((d) => same(d.mpp, mpp))?.count ?? 0
  // Sheet printed "to fit": it says 1:100 and measures 1:97.
  const writtenFor = (mpp: number) => {
    const w = [...written].sort((a, b) => Math.abs(Math.log(scaleOf(mpp) / a)) - Math.abs(Math.log(scaleOf(mpp) / b)))[0]
    return w && !same(metersPerPoint(w), mpp, 0.004) && same(metersPerPoint(w), mpp, 0.3) ? w : undefined
  }

  if (viewports.length) {
    // Unit left blank: the one that the dimensions, or else a plausible scale, confirm.
    const units = viewports.map((v) => {
      if (v.meters) return v.meters
      const options = [1, 0.01, 0.001].map((u) => {
        const n = scaleOf(v.units * u)
        const usual = Math.min(...USUAL.map((k) => Math.abs(n / k - 1)))
        return { u, score: confirm(v.units * u) * 10 + (written.some((w) => same(n, w, 0.05)) ? 6 : 0) + (n >= 18 && n <= 1100 ? 3 : 0) + (usual < 0.01 ? 1 : 0) }
      })
      return options.sort((a, b) => b.score - a.score)[0].u
    })
    const all = viewports.map((v, i) => v.units * units[i])
    let mpp = all[0]
    const n = scaleOf(mpp)
    if (n >= 1 && n <= 20000) {
      // The file rounds the factor to a few digits: a usual scale that near is the exact one.
      mpp = snapUsual(mpp, 0.0004)
      return { metersPerPoint: mpp, source: 'arquivo', checked: confirm(mpp), written: writtenFor(mpp), others: others(mpp, all), sure: true }
    }
  }
  // A handful of matches out of nowhere is chance (tables, lists), not dimensions.
  // So are a few matches while other scales have nearly as many (cm × mm is the same reading).
  const tenfold = (x: number) => Math.abs(Math.log10(x) - Math.round(Math.log10(x))) < 0.01
  const contested = dims.slice(1).some((d) => d.votes >= dims[0].votes * 0.6 && !tenfold(d.mpp / dims[0].mpp))
  const enough = dims.length > 0 && dims[0].votes >= (contested ? 10 : 4)
  if (dims.length && (enough || written.some((w) => same(metersPerPoint(w), dims[0].mpp, 0.01)))) {
    const d = dims[0]
    const mpp = snapUsual(d.mpp, 0.004)
    const rivals = dims.slice(1).filter((x) => x.votes >= d.votes * 0.6 && !same(x.mpp, mpp, 0.15))
    const agrees = written.some((w) => same(metersPerPoint(w), mpp, 0.004))
    return {
      metersPerPoint: mpp,
      source: 'cotas',
      checked: d.count,
      written: writtenFor(mpp),
      others: others(mpp, rivals.map((x) => x.mpp)).filter((n) => n >= 10),
      sure: agrees || (d.votes >= 5 && !rivals.length),
    }
  }
  if (written.length) return { metersPerPoint: metersPerPoint(written[0]), source: 'texto', checked: 0, others: written.slice(1), sure: false }
  return null
}

/** "1:50", "1:97,4" */
export function scaleLabel(mpp: number) {
  const n = scaleOf(mpp)
  const r = Math.round(n)
  return `1:${(Math.abs(n - r) < 0.05 ? r : Math.round(n * 10) / 10).toLocaleString('pt-BR')}`
}
