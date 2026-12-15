/**
 * Pure geometry for foundations (bloco / sapata): footprint shapes, chamfers, pile layouts.
 * Footprints are in local coordinates (meters) centered on the footing's position: X is the
 * world X axis, Y is the world Z axis. Triangles are centered on their centroid.
 */
import { pointInPolygon, polygonArea, polygonPerimeter } from '@/geometry/polygon'
import type { Vec2 } from '@/types'

export type FootingShape = 'retangular' | 'triangular'

/** Edge distance from a pile's center to the block face: radius + 15cm (m) */
export const PILE_EDGE = 0.15
/** Typical pile spacing, in diameters */
export const PILE_SPACING = 3
/** Most piles one block can hold */
export const MAX_PILES = 50

/** Cuts every corner of a polygon by `c` along both adjacent edges. */
export function chamferPolygon(poly: Vec2[], c: number): Vec2[] {
  if (c <= 0 || poly.length < 3) return poly
  const out: Vec2[] = []
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const v = poly[i]
    const prev = poly[(i - 1 + n) % n]
    const next = poly[(i + 1) % n]
    const lp = Math.hypot(prev[0] - v[0], prev[1] - v[1])
    const ln = Math.hypot(next[0] - v[0], next[1] - v[1])
    // Never cut past the middle of an edge.
    const cut = Math.min(c, 0.45 * lp, 0.45 * ln)
    out.push([v[0] + ((prev[0] - v[0]) / lp) * cut, v[1] + ((prev[1] - v[1]) / lp) * cut])
    out.push([v[0] + ((next[0] - v[0]) / ln) * cut, v[1] + ((next[1] - v[1]) / ln) * cut])
  }
  return out
}

function rotate(poly: Vec2[], degrees: number): Vec2[] {
  const r = (degrees * Math.PI) / 180
  const cos = Math.round(Math.cos(r) * 1e9) / 1e9
  const sin = Math.round(Math.sin(r) * 1e9) / 1e9
  return poly.map(([x, z]) => [x * cos - z * sin, x * sin + z * cos])
}

/**
 * Footprint of the foundation. Rectangle: width along X, length along Y.
 * Triangle (isosceles): base = width, height = length, apex pointing −Y at rotation 0.
 */
export function footprintPolygon(
  shape: FootingShape,
  width: number,
  length: number,
  chamfer: number,
  rotation = 0,
): Vec2[] {
  let poly: Vec2[]
  if (shape === 'triangular') {
    poly = [
      [-width / 2, length / 3],
      [width / 2, length / 3],
      [0, (-2 * length) / 3],
    ]
    poly = rotate(poly, rotation)
  } else {
    poly = [
      [-width / 2, -length / 2],
      [width / 2, -length / 2],
      [width / 2, length / 2],
      [-width / 2, length / 2],
    ]
  }
  return chamferPolygon(poly, chamfer)
}

export function bbox(poly: Vec2[]) {
  const xs = poly.map((p) => p[0])
  const zs = poly.map((p) => p[1])
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }
}

export function shapeStats(poly: Vec2[]) {
  const b = bbox(poly)
  return { area: polygonArea(poly), perimeter: polygonPerimeter(poly), sizeX: b.maxX - b.minX, sizeZ: b.maxZ - b.minZ }
}

/** Standard pile layout for a count, spacing = 3 diameters, centered on the footing. */
export function defaultPileLayout(count: number, diameter: number, shape: FootingShape, rotation = 0): Vec2[] {
  const s = PILE_SPACING * diameter
  const n = Math.max(1, Math.min(MAX_PILES, Math.round(count)))
  let pts: Vec2[]
  if (n === 1) pts = [[0, 0]]
  else if (n === 2) pts = [[-s / 2, 0], [s / 2, 0]]
  else if (n === 3 && shape === 'triangular') {
    const h = (s * Math.sqrt(3)) / 2
    pts = rotate(
      [
        [-s / 2, h / 3],
        [s / 2, h / 3],
        [0, (-2 * h) / 3],
      ],
      rotation,
    )
  } else if (shape === 'triangular') {
    // Rows of 1, 2, 3… from the apex (−Y), so the piles fill a triangle; last row centered.
    pts = []
    const dz = (s * Math.sqrt(3)) / 2
    for (let row = 0, placed = 0; placed < n; row++) {
      const inRow = Math.min(row + 1, n - placed)
      for (let k = 0; k < inRow; k++) pts.push([(k - (inRow - 1) / 2) * s, row * dz])
      placed += inRow
    }
    // Center on the centroid of the pile group.
    const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length
    pts = rotate(
      pts.map(([x, z]) => [x, z - cz] as Vec2),
      rotation,
    )
  } else if (n === 3) pts = [[-s, 0], [0, 0], [s, 0]]
  else if (n === 4) pts = [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]]
  else if (n === 5) pts = [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2], [0, 0]]
  else {
    // 6+: near-square grid; a shorter last row is centered.
    pts = []
    const cols = Math.ceil(Math.sqrt(n))
    const rows = Math.ceil(n / cols)
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / cols)
      const inRow = row === rows - 1 ? n - row * cols : cols
      const col = i % cols
      pts.push([(col - (inRow - 1) / 2) * s, (row - (rows - 1) / 2) * s])
    }
  }
  return pts.map(([x, z]) => [round3(x), round3(z)])
}

/** Block size (width, length) that keeps every pile PILE_EDGE + radius inside the faces. */
export function fitBlockToPiles(piles: Vec2[], diameter: number, shape: FootingShape, rotation = 0) {
  const e = diameter / 2 + PILE_EDGE
  if (shape === 'triangular') {
    // Grow an equilateral-ish triangle until every pile is `e` inside it.
    for (let side = 0.6; side < 40; side += 0.05) {
      const tri = footprintPolygon('triangular', side, (side * Math.sqrt(3)) / 2, 0, rotation)
      if (piles.every((p) => insideBy(p, tri, e))) {
        return { width: round2(side), length: round2((side * Math.sqrt(3)) / 2) }
      }
    }
  }
  const b = bbox(piles.length ? piles : [[0, 0]])
  return { width: round2(b.maxX - b.minX + 2 * e), length: round2(b.maxZ - b.minZ + 2 * e) }
}

/** True if a circle of radius r around p fits inside the polygon (approximated with 8 points). */
export function insideBy(p: Vec2, poly: Vec2[], r: number): boolean {
  if (!pointInPolygon(p, poly, 0)) return false
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    if (!pointInPolygon([p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)], poly, 0)) return false
  }
  return true
}

/**
 * Scale (per axis) of the sapata's top so it holds the pedestal (`topX` × `topZ`):
 * rectangle scales per axis; other shapes scale uniformly until the pedestal fits.
 */
export function topScale(shape: FootingShape, poly: Vec2[], width: number, length: number, topX: number, topZ: number) {
  if (shape !== 'triangular') return { kx: Math.min(1, topX / width), kz: Math.min(1, topZ / length) }
  const corners: Vec2[] = [
    [-topX / 2, -topZ / 2],
    [topX / 2, -topZ / 2],
    [topX / 2, topZ / 2],
    [-topX / 2, topZ / 2],
  ]
  for (let k = 0.1; k <= 1; k += 0.01) {
    const scaled = poly.map(([x, z]) => [x * k, z * k] as Vec2)
    if (corners.every((c) => pointInPolygon(c, scaled, 0))) return { kx: k, kz: k }
  }
  return { kx: 1, kz: 1 }
}

/** Volume of a frustum whose section is the base polygon scaled linearly from 1 to (kx, kz). */
export function frustumVolume(baseArea: number, kx: number, kz: number, h: number) {
  return h * baseArea * (1 + (kx - 1) / 2 + (kz - 1) / 2 + ((kx - 1) * (kz - 1)) / 3)
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}
function round3(n: number) {
  return Math.round(n * 1000) / 1000
}
