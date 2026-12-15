import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { distance2 } from '@/geometry/polygon'
import { columnFootprint, linkedColumn, linkedFooting } from '@/modules/structure/common'
import { footingModule, presetProps } from '@/modules/structure/footing'
import { beamModule } from '@/modules/structure/beam'
import { slabModule } from '@/modules/structure/slab'
import { nextIndex } from '@/modules/drawing'
import { nextQuarter } from '@/modules/quarterTurn'
import { rememberAll } from '@/modules/sticky'

/**
 * Structural connections are deduced from position: whatever touches is connected.
 * - footing ↔ column: footing.props.columnId (set automatically when one is placed on the other)
 * - beam end on a column, slab corner on a column / beam end: same point (within the column size)
 * Moving keeps them together: see planMove.
 */

const POINT_TOL = 0.05

/** How far from a column's center a point still counts as "on the column" */
function columnReach(column: ElementRecord) {
  const [a, b] = columnFootprint(column)
  return Math.max(POINT_TOL, Math.hypot(a, b) / 2 + 0.02)
}

const pos = (el: ElementRecord) => (el.props.position as Vec2) ?? [0, 0]
const sameLevel = (a: ElementRecord, b: ElementRecord) => a.placement.levelId === b.placement.levelId

function beamEnds(beam: ElementRecord): [Vec2, Vec2] {
  return [(beam.props.start as Vec2) ?? [0, 0], (beam.props.end as Vec2) ?? [0, 0]]
}
function slabVertices(slab: ElementRecord): Vec2[] {
  return (slab.props.vertices as Vec2[]) ?? []
}

export interface Connections {
  footing?: ElementRecord
  column?: ElementRecord
  columns: ElementRecord[]
  beams: ElementRecord[]
  slabs: ElementRecord[]
  piles: ElementRecord[]
}

/** Everything a structural element is connected to. */
export function connectionsOf(el: ElementRecord, elements: ElementRecord[]): Connections {
  const out: Connections = { columns: [], beams: [], slabs: [], piles: [] }
  const columns = elements.filter((e) => e.type === 'column' && sameLevel(e, el))
  const onColumn = (p: Vec2) => columns.find((c) => distance2(pos(c), p) <= columnReach(c))

  if (el.type === 'column') {
    const reach = columnReach(el)
    out.footing = linkedFooting(el.id, elements)
    if (out.footing) out.piles = elements.filter((e) => e.type === 'pile' && e.relations.hostId === out.footing!.id)
    out.beams = elements.filter(
      (e) => e.type === 'beam' && sameLevel(e, el) && beamEnds(e).some((p) => distance2(p, pos(el)) <= reach),
    )
    out.slabs = elements.filter(
      (e) => e.type === 'slab' && sameLevel(e, el) && slabVertices(e).some((p) => distance2(p, pos(el)) <= reach),
    )
  } else if (el.type === 'footing') {
    out.column = linkedColumn(el, elements)
    out.piles = elements.filter((e) => e.type === 'pile' && e.relations.hostId === el.id)
  } else if (el.type === 'beam') {
    out.columns = beamEnds(el)
      .map(onColumn)
      .filter((c): c is ElementRecord => !!c)
    const [a, b] = beamEnds(el)
    out.slabs = elements.filter(
      (e) =>
        e.type === 'slab' &&
        sameLevel(e, el) &&
        slabVertices(e).some((p) => distance2(p, a) <= POINT_TOL || distance2(p, b) <= POINT_TOL),
    )
  } else if (el.type === 'slab') {
    out.columns = columns.filter((c) => slabVertices(el).some((p) => distance2(p, pos(c)) <= columnReach(c)))
    const verts = slabVertices(el)
    out.beams = elements.filter(
      (e) =>
        e.type === 'beam' &&
        sameLevel(e, el) &&
        beamEnds(e).every((p) => verts.some((v) => distance2(v, p) <= POINT_TOL)),
    )
  }
  return out
}

// ---------------------------------------------------------------- moving

type PointRef = { id: string; key: 'start' | 'end' } | { id: string; vertex: number }

export interface MovePlan {
  /** Elements translated as a whole */
  whole: Set<string>
  /** Single points (beam ends, slab corners) that follow a moved column */
  points: PointRef[]
}

/** What moves when the given elements are dragged: themselves plus what is attached to them. */
export function planMove(ids: string[], elements: ElementRecord[]): MovePlan {
  const byId = new Map(elements.map((e) => [e.id, e]))
  const whole = new Set<string>()
  const queue = [...ids]
  while (queue.length) {
    const id = queue.pop()!
    if (whole.has(id)) continue
    const el = byId.get(id)
    if (!el) continue
    whole.add(id)
    // Openings follow their wall by themselves (they store an offset along it).
    if (el.type === 'column') {
      const f = linkedFooting(el.id, elements)
      if (f) queue.push(f.id)
    } else if (el.type === 'footing') {
      const c = linkedColumn(el, elements)
      if (c) queue.push(c.id)
      for (const p of elements) if (p.type === 'pile' && p.relations.hostId === el.id) queue.push(p.id)
    } else if (el.type === 'floor') {
      for (const c of elements) if (c.type === 'ceiling' && c.relations.roomId === el.id) queue.push(c.id)
    } else if (el.type === 'yard') {
      // The vagas go along with their estacionamento.
      for (const v of elements) if (v.type === 'parkingSpot' && v.relations.hostId === el.id) queue.push(v.id)
    }
  }

  // Beam ends and slab corners sitting on a moved column follow it.
  const points: PointRef[] = []
  const movedColumns = [...whole].map((id) => byId.get(id)!).filter((e) => e.type === 'column')
  for (const col of movedColumns) {
    const reach = columnReach(col)
    for (const e of elements) {
      if (whole.has(e.id) || !sameLevel(e, col)) continue
      if (e.type === 'beam') {
        const [a, b] = beamEnds(e)
        if (distance2(a, pos(col)) <= reach) points.push({ id: e.id, key: 'start' })
        if (distance2(b, pos(col)) <= reach) points.push({ id: e.id, key: 'end' })
      } else if (e.type === 'slab') {
        slabVertices(e).forEach((v, i) => {
          if (distance2(v, pos(col)) <= reach) points.push({ id: e.id, vertex: i })
        })
      }
    }
  }
  return { whole, points }
}

/** Coordinates kept to the millimetre (no 0.6000000000000001) */
const mm = (n: number) => Math.round(n * 1000) / 1000
const add = (p: Vec2, dx: number, dz: number): Vec2 => [mm(p[0] + dx), mm(p[1] + dz)]

/** Props of an element shifted by (dx, dz) — whatever geometry it stores. */
export function translateProps(el: ElementRecord, dx: number, dz: number): Record<string, unknown> {
  const p = el.props
  const out: Record<string, unknown> = {}
  if (Array.isArray(p.position)) out.position = add(p.position as Vec2, dx, dz)
  if (Array.isArray(p.start)) out.start = add(p.start as Vec2, dx, dz)
  if (Array.isArray(p.end)) out.end = add(p.end as Vec2, dx, dz)
  if (Array.isArray(p.vertices)) out.vertices = (p.vertices as Vec2[]).map((v) => add(v, dx, dz))
  return out
}

/** True if the element has geometry that can be translated (openings slide on their wall instead). */
export function isMovable(el: ElementRecord) {
  if (el.relations.hostId && el.type !== 'pile' && el.type !== 'parkingSpot') return false
  const p = el.props
  return Array.isArray(p.position) || Array.isArray(p.start) || Array.isArray(p.vertices)
}

/** The elements after moving the plan by (dx, dz), starting from a snapshot. */
export function applyMove(plan: MovePlan, base: ElementRecord[], dx: number, dz: number): ElementRecord[] {
  const pointsById = new Map<string, PointRef[]>()
  for (const r of plan.points) pointsById.set(r.id, [...(pointsById.get(r.id) ?? []), r])
  return base.map((el) => {
    if (plan.whole.has(el.id)) return { ...el, props: { ...el.props, ...translateProps(el, dx, dz) } }
    const refs = pointsById.get(el.id)
    if (!refs) return el
    const props = { ...el.props }
    for (const r of refs) {
      if ('key' in r) props[r.key] = add(el.props[r.key] as Vec2, dx, dz)
      else {
        const verts = [...((props.vertices as Vec2[]) ?? [])]
        verts[r.vertex] = add(slabVertices(el)[r.vertex], dx, dz)
        props.vertices = verts
      }
    }
    return { ...el, props }
  })
}

/** Reference point used to snap a drag (the element's main point). */
export function anchorOf(el: ElementRecord): Vec2 | null {
  const p = el.props
  if (Array.isArray(p.position)) return p.position as Vec2
  if (Array.isArray(p.start)) return p.start as Vec2
  if (Array.isArray(p.vertices) && (p.vertices as Vec2[]).length) return (p.vertices as Vec2[])[0]
  return null
}

// ---------------------------------------------------------------- quick actions

/** A footing (current preset in the Sapata button) under each column that has none. */
export function addFootingsUnder(columns: ElementRecord[]) {
  const store = useEditorStore.getState()
  const free = columns.filter((c) => !linkedFooting(c.id, store.elements))
  if (!free.length) {
    store.notify('Todos esses pilares já têm fundação')
    return
  }
  const first = nextIndex('footing')
  store.addElements(
    free.map((c, i) =>
      footingModule.create({
        name: `Sapata ${first + i}`,
        props: { ...presetProps({ ...store.footingPreset, type: store.footingPreset.type === 'estacas' ? 'bloco' : store.footingPreset.type }), position: [...pos(c)], columnId: c.id },
        placement: { ...c.placement },
      }),
    ),
  )
  store.notify(`${free.length} fundaç${free.length > 1 ? 'ões criadas' : 'ão criada'} sob os pilares`)
}

const ALIGN = 0.05

/**
 * Beams between neighbouring columns that are aligned (same X or same Y), like a grid:
 * each column connects to the nearest selected column in each of the 4 directions.
 */
export function addBeamsBetween(columns: ElementRecord[]) {
  const store = useEditorStore.getState()
  const pairs = new Map<string, [ElementRecord, ElementRecord]>()
  for (const a of columns) {
    for (const axis of [0, 1] as const) {
      const other = axis === 0 ? 1 : 0
      for (const dir of [1, -1]) {
        let best: ElementRecord | undefined
        let bestD = Infinity
        for (const b of columns) {
          if (b === a || !sameLevel(a, b)) continue
          if (Math.abs(pos(b)[other] - pos(a)[other]) > ALIGN) continue
          const d = (pos(b)[axis] - pos(a)[axis]) * dir
          if (d > ALIGN && d < bestD) {
            bestD = d
            best = b
          }
        }
        if (best) pairs.set([a.id, best.id].sort().join('|'), [a, best])
      }
    }
  }
  const existing = store.elements.filter((e) => e.type === 'beam')
  const exists = (p: Vec2, q: Vec2) =>
    existing.some((b) => {
      const [s, e] = beamEnds(b)
      return (distance2(s, p) < POINT_TOL && distance2(e, q) < POINT_TOL) || (distance2(s, q) < POINT_TOL && distance2(e, p) < POINT_TOL)
    })
  const todo = [...pairs.values()].filter(([a, b]) => !exists(pos(a), pos(b)))
  if (!todo.length) {
    store.notify(pairs.size ? 'As vigas entre esses pilares já existem' : 'Nenhum par de pilares alinhado (mesmo X ou mesmo Y)')
    return
  }
  const first = nextIndex('beam')
  store.addElements(
    todo.map(([a, b], i) =>
      beamModule.create({
        name: beamModule.defaultName(first + i),
        props: { start: [...pos(a)], end: [...pos(b)] },
        placement: { ...a.placement },
      }),
    ),
  )
  store.notify(`${todo.length} viga${todo.length > 1 ? 's' : ''} criada${todo.length > 1 ? 's' : ''} entre os pilares`)
}

/** Convex hull (counter-clockwise), for the slab over a set of columns. */
function hull(points: Vec2[]): Vec2[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: Vec2[] = []
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 1e-9) lower.pop()
    lower.push(q)
  }
  const upper: Vec2[] = []
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 1e-9) upper.pop()
    upper.push(q)
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

/** A ceiling slab over the outline of the selected columns. */
export function addSlabOver(columns: ElementRecord[]) {
  const store = useEditorStore.getState()
  const outline = hull(columns.map((c) => [...pos(c)] as Vec2))
  if (outline.length < 3) {
    store.notify('Selecione pelo menos 3 pilares que não estejam em linha')
    return
  }
  store.addElement(
    slabModule.create({
      name: slabModule.defaultName(nextIndex('slab')),
      props: { vertices: outline, mode: 'teto' },
      placement: { ...columns[0].placement },
    }),
  )
  store.notify('Laje criada sobre os pilares — ela acompanha os pilares quando eles se movem')
}

// ---------------------------------------------------------------- rotating 90°

/** Plan-view point rotated 90° around c (same direction as footing rotation). */
/** Where each column face ends up after a 90° turn (see COLUMN_FACES: 1 = −Z, 2 = +X, 3 = +Z, 4 = −X). */
const FACE_AFTER_TURN: Record<string, string> = { '1': '2', '2': '3', '3': '4', '4': '1' }
const turn = (p: Vec2, c: Vec2): Vec2 => [mm(c[0] - (p[1] - c[1])), mm(c[1] + (p[0] - c[0]))]

function centerOf(el: ElementRecord): Vec2 | null {
  const p = el.props
  if (Array.isArray(p.position)) return p.position as Vec2
  if (Array.isArray(p.start) && Array.isArray(p.end)) {
    const a = p.start as Vec2
    const b = p.end as Vec2
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  }
  const v = (p.vertices as Vec2[]) ?? []
  if (!v.length) return null
  return [v.reduce((s, q) => s + q[0], 0) / v.length, v.reduce((s, q) => s + q[1], 0) / v.length]
}

/**
 * Rotates the given elements 90° around their common center, with what is connected
 * (footing + piles with a column, beam ends and slab corners on it). One undo step.
 */
export function rotateSelection90(ids: string[]) {
  const store = useEditorStore.getState()
  const els = store.elements.filter((e) => ids.includes(e.id) && isMovable(e))
  const centers = els.map(centerOf).filter((c): c is Vec2 => !!c)
  if (!centers.length) return false
  const c: Vec2 = [
    centers.reduce((s, q) => s + q[0], 0) / centers.length,
    centers.reduce((s, q) => s + q[1], 0) / centers.length,
  ]
  const plan = planMove(
    els.map((e) => e.id),
    store.elements,
  )
  const pointsById = new Map<string, PointRef[]>()
  for (const r of plan.points) pointsById.set(r.id, [...(pointsById.get(r.id) ?? []), r])

  const next = store.elements.map((el) => {
    if (plan.whole.has(el.id)) {
      const p = el.props
      const props: Record<string, unknown> = { ...p }
      if (Array.isArray(p.position)) props.position = turn(p.position as Vec2, c)
      if (Array.isArray(p.start)) props.start = turn(p.start as Vec2, c)
      if (Array.isArray(p.end)) props.end = turn(p.end as Vec2, c)
      if (Array.isArray(p.vertices)) props.vertices = (p.vertices as Vec2[]).map((v) => turn(v, c))
      if (el.type === 'column') {
        // A rectangle turned 180° has the same footprint, so the section only swaps axes;
        // the faces' own finishes go round with it (face 1 → 2 → 3 → 4 → 1).
        props.rotation = p.rotation === '90' ? '0' : '90'
        const ff = p.faceFinishes as Record<string, unknown> | undefined
        if (ff && p.section !== 'circular') {
          const turned: Record<string, unknown> = {}
          for (const [face, layers] of Object.entries(ff)) turned[FACE_AFTER_TURN[face] ?? face] = layers
          props.faceFinishes = turned
        }
        const ox = Number(p.topOffsetX ?? 0)
        const oy = Number(p.topOffsetY ?? 0)
        if (ox || oy) {
          props.topOffsetX = -oy
          props.topOffsetY = ox
        }
      }
      // Each press adds 90°: four presses bring them back.
      if (el.type === 'facility' || el.type === 'yard' || el.type === 'parkingSpot') props.rotation = nextQuarter(p.rotation)
      if (el.type === 'footing') {
        // Rectangles are drawn axis-aligned: turning them swaps B and L.
        if (p.shape === 'triangular') props.rotation = String((Number(p.rotation ?? 0) + 90) % 360)
        else {
          props.width = p.length
          props.length = p.width
        }
      }
      return { ...el, props }
    }
    const refs = pointsById.get(el.id)
    if (!refs) return el
    const props = { ...el.props }
    for (const r of refs) {
      if ('key' in r) props[r.key] = turn(el.props[r.key] as Vec2, c)
      else {
        const verts = [...((props.vertices as Vec2[]) ?? [])]
        verts[r.vertex] = turn(slabVertices(el)[r.vertex], c)
        props.vertices = verts
      }
    }
    return { ...el, props }
  })
  store.setElements(next)
  // The next vagas placed come out turned like the last one turned.
  const spot = next.find((e) => e.type === 'parkingSpot' && plan.whole.has(e.id))
  if (spot) rememberAll(spot)
  return true
}
