/*
 * Faixas de acabamento de uma face da parede, de baixo para cima (ex.: cerâmica até 1,50 m,
 * perfil, textura até o teto). Pure numbers: used by the 3D, the budget and the builder.
 */

export type TrimKind = 'aluminio' | 'pastilha' | 'granito'

export interface BandTrim {
  kind: TrimKind
  color: string
}

export interface WallBand {
  /** Height of the band's top from the floor (m); null = up to the top of the wall */
  top: number | null
  /** Finish layers, inner to outer */
  layers: string[]
  color: string
  /** Piece that finishes the joint with the band above */
  trim?: BandTrim | null
}

export const TRIMS: Record<TrimKind, { label: string; height: number; color: string; code: string }> = {
  aluminio: { label: 'Perfil de alumínio', height: 0.012, color: '#c9ccd1', code: '04.050.001' },
  pastilha: { label: 'Faixa de pastilha (10 cm)', height: 0.1, color: '#5b8fa8', code: '04.050.002' },
  granito: { label: 'Filete de granito (5 cm)', height: 0.05, color: '#4a4744', code: '04.050.003' },
}

export interface BandSpan {
  index: number
  y0: number
  y1: number
  layers: string[]
  color: string
}
export interface TrimSpan {
  y0: number
  y1: number
  kind: TrimKind
  color: string
}

/** Where each band and trim ends up on a wall of this height (what doesn't fit is cut). */
export function layoutBands(bands: WallBand[], height: number): { bands: BandSpan[]; trims: TrimSpan[] } {
  const out: { bands: BandSpan[]; trims: TrimSpan[] } = { bands: [], trims: [] }
  let y = 0
  bands.forEach((b, index) => {
    if (y >= height - 1e-6) return
    const last = index === bands.length - 1
    const y1 = last || b.top == null ? height : Math.min(height, Math.max(y, b.top))
    if (y1 - y > 1e-6) out.bands.push({ index, y0: y, y1, layers: b.layers, color: b.color })
    y = y1
    if (!last && b.trim && y < height - 1e-6) {
      const t1 = Math.min(height, y + TRIMS[b.trim.kind].height)
      out.trims.push({ y0: y, y1: t1, kind: b.trim.kind, color: b.trim.color })
      y = t1
    }
  })
  return out
}

interface Box {
  z0: number
  z1: number
  y0: number
  y1: number
}

/** Area of the wall between two heights, without the openings that cross it (m²). */
export function areaBetween(length: number, y0: number, y1: number, openings: Box[]): number {
  let area = length * Math.max(0, y1 - y0)
  for (const o of openings) {
    area -= Math.max(0, o.z1 - o.z0) * Math.max(0, Math.min(y1, o.y1) - Math.max(y0, o.y0))
  }
  return Math.max(0, area)
}

/** Length of a horizontal piece at height y: it stops at the openings it meets (m). */
export function lengthAt(length: number, y: number, openings: Box[]): number {
  let l = length
  for (const o of openings) if (y > o.y0 && y < o.y1) l -= Math.max(0, o.z1 - o.z0)
  return Math.max(0, l)
}

/** The part of a solid piece of wall between two heights; null when they don't meet. */
export function clipBox<T extends Box>(box: T, y0: number, y1: number): T | null {
  const a = Math.max(box.y0, y0)
  const b = Math.min(box.y1, y1)
  return b - a > 1e-4 ? { ...box, y0: a, y1: b } : null
}

/** Splits a band in two halves; the lower one keeps the settings and gets no trim yet. */
export function splitBand(bands: WallBand[], index: number, height: number): WallBand[] {
  const from = index > 0 ? (bands[index - 1].top ?? 0) : 0
  const to = index === bands.length - 1 ? height : (bands[index].top ?? height)
  const middle = Math.round(((from + to) / 2) * 20) / 20
  const lower: WallBand = { ...bands[index], top: middle, trim: null }
  return [...bands.slice(0, index), lower, bands[index], ...bands.slice(index + 1)]
}

/** Removes a band: the one above takes its room (or the one below, for the top band). */
export function removeBand(bands: WallBand[], index: number): WallBand[] {
  if (bands.length < 2) return bands
  const next = bands.filter((_, i) => i !== index)
  const last = next.length - 1
  next[last] = { ...next[last], top: null, trim: null }
  return next
}

/** From where to where the finish goes, from the foot of the piece (m); null = to the top. */
export interface FinishRange {
  from?: number
  to?: number | null
}

/** The heights finished on one face ('a', 'b'; 'all' for a column). */
export function finishLimits(ranges: unknown, face: string, height: number): [number, number] {
  const r = (ranges as Record<string, FinishRange> | undefined)?.[face]
  const y0 = Math.min(height, Math.max(0, Number(r?.from ?? 0)))
  const y1 = r?.to == null ? height : Math.min(height, Math.max(y0, Number(r.to)))
  return [y0, y1]
}

/** Cuts what is outside the finished heights. */
export function clipLayout(layout: { bands: BandSpan[]; trims: TrimSpan[] }, y0: number, y1: number) {
  const cut = <T extends { y0: number; y1: number }>(list: T[]) =>
    list.map((s) => ({ ...s, y0: Math.max(s.y0, y0), y1: Math.min(s.y1, y1) })).filter((s) => s.y1 - s.y0 > 1e-6)
  return { bands: cut(layout.bands), trims: cut(layout.trims) }
}
