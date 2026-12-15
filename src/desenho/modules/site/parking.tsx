import { isQuarterTurned, quarterYaw } from '@/modules/quarterTurn'
import { memo } from 'react'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { rectangleFromCorners } from '@/geometry/polygon'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, materialKey, SelectionEdges } from '@/modules/shared'
import { stickyProps } from '@/modules/sticky'
import { registry } from '@/engine/registry'
import { BikeRack, Bicycle, Car, carColor, Motorcycle } from '@/modules/site/vehicles'

/*
 * Vagas de carro, moto e bicicleta: placed one by one (inside the estacionamento, or
 * anywhere). They are only the layout — the floor is billed by the estacionamento.
 */

export const SPOT_KINDS = {
  carro: { label: 'Vaga de carro', width: 2.5, depth: 5, color: '#3b82f6' },
  moto: { label: 'Vaga de moto', width: 1, depth: 2.2, color: '#f59e0b' },
  bicicleta: { label: 'Vaga de bicicleta', width: 0.7, depth: 1.9, color: '#10b981' },
} as const
export type SpotKind = keyof typeof SPOT_KINDS

const groundLevelId = () => useEditorStore.getState().levels.find((l) => l.index === 0)?.id ?? ''
const noRaycast = () => null
const cm = (n: number) => Math.round(n * 1e6) / 1e6

export function getSpotProps(el: ElementRecord) {
  const p = el.props
  const kind: SpotKind = (p.kind as SpotKind) in SPOT_KINDS ? (p.kind as SpotKind) : 'carro'
  const k = SPOT_KINDS[kind]
  const turned = isQuarterTurned(p.rotation)
  return {
    kind,
    position: (p.position as Vec2) ?? [0, 0],
    turned,
    yaw: quarterYaw(p.rotation),
    width: k.width,
    depth: k.depth,
    sx: turned ? k.depth : k.width,
    sz: turned ? k.width : k.depth,
  }
}

/** Vagas by kind, e.g. for the estacionamento's label. */
export function spotCounts(elements: ElementRecord[], inside?: (p: Vec2) => boolean) {
  const n = { carro: 0, moto: 0, bicicleta: 0 }
  for (const e of elements) {
    if (e.type !== 'parkingSpot') continue
    const s = getSpotProps(e)
    if (inside && !inside(s.position)) continue
    n[s.kind]++
  }
  return n
}

function SpotMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const s = getSpotProps(element)
  const [x, z] = s.position
  const w = s.width
  const d = s.depth
  const color = SPOT_KINDS[s.kind].color
  const line = (pos: [number, number, number], size: [number, number, number], key: string) => (
    <mesh key={key} position={pos} raycast={noRaycast}>
      <boxGeometry args={size} />
      <meshBasicMaterial color="#ffffff" />
    </mesh>
  )
  return (
    <group
      position={[x, baseY + 0.09, z]}
      rotation={[0, s.yaw, 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      {/* faint fill (also what is clicked) */}
      <mesh position={[0, 0.004, 0]}>
        <boxGeometry args={[w, 0.008, d]} />
        <meshBasicMaterial key={materialKey(ghost)} color={color} transparent opacity={ghost ? 0.08 : selected ? 0.4 : 0.18} depthWrite={false} />
        {selected && <SelectionEdges />}
      </mesh>
      {/* painted lines: both sides and the back, open at the front */}
      {!ghost && (
        <>
          {line([-w / 2, 0.01, 0], [0.08, 0.01, d], 'l')}
          {line([w / 2, 0.01, 0], [0.08, 0.01, d], 'r')}
          {line([0, 0.01, -d / 2], [w, 0.01, 0.08], 'b')}
        </>
      )}
      {/* the vehicle, so the layout reads in plan and in 3D */}
      {s.kind === 'carro' && <Car color={carColor(element.id)} ghost={ghost} />}
      {s.kind === 'moto' && <Motorcycle color={carColor(element.id + 'm') === '#e5e7eb' ? '#dc2626' : carColor(element.id + 'm')} ghost={ghost} />}
      {s.kind === 'bicicleta' && (
        <group>
          <group position={[-0.08, 0, 0]}>
            <Bicycle color="#0d9488" ghost={ghost} />
          </group>
          <BikeRack ghost={ghost} />
        </group>
      )}
    </group>
  )
}

/**
 * A click close to a vaga of the same kind and direction lines the new one up beside it,
 * so a row of vagas is just clicks one after the other. Returns the places to try, best
 * first: the side the click is on, then the other side.
 */
function besideNeighbor(kind: SpotKind, turned: boolean, at: Vec2): Vec2[] {
  const store = useEditorStore.getState()
  const k = SPOT_KINDS[kind]
  // along = axis of the row (the vaga's width), across = its depth
  const ax = turned ? 1 : 0
  const cx = turned ? 0 : 1
  let best: { o: Vec2; side: number; dist: number } | null = null
  for (const e of store.elements) {
    if (e.type !== 'parkingSpot') continue
    const o = getSpotProps(e)
    if (o.kind !== kind || o.turned !== turned) continue
    const dAlong = at[ax] - o.position[ax]
    const dAcross = at[cx] - o.position[cx]
    if (Math.abs(dAlong) > k.width * 1.5 || Math.abs(dAcross) > k.depth / 2) continue
    const dist = Math.hypot(dAlong, dAcross)
    if (!best || dist < best.dist) best = { o: o.position, side: dAlong >= 0 ? 1 : -1, dist }
  }
  if (!best) return []
  const place = (side: number): Vec2 => {
    const p: Vec2 = [0, 0]
    p[ax] = cm(best!.o[ax] + side * k.width)
    p[cx] = best!.o[cx]
    return p
  }
  return [place(best.side), place(-best.side)]
}

/** Footprint of a vaga (axis-aligned), optionally at another position. */
function spotBox(el: ElementRecord, at?: Vec2) {
  const s = getSpotProps(el)
  const [x, z] = at ?? s.position
  return { x0: x - s.sx / 2, x1: x + s.sx / 2, z0: z - s.sz / 2, z1: z + s.sz / 2 }
}

const EPS = 0.005
type Box = ReturnType<typeof spotBox>
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS

/** Bounds of an estacionamento area. */
function areaBox(area: ElementRecord): Box | null {
  const v = registry.get('yard')?.geometry?.(area)?.vertices
  if (!v || v.length < 3) return null
  const xs = v.map((q) => q[0])
  const zs = v.map((q) => q[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}

/**
 * Where the vaga can stand near `at`: pushed back inside its estacionamento, and null if
 * it would sit over another vaga (or doesn't fit in the area at all).
 */
export function fitSpot(el: ElementRecord, elements: ElementRecord[], at?: Vec2): Vec2 | null {
  const s = getSpotProps(el)
  const area = elements.find((e) => e.id === el.relations.hostId)
  const ab = area ? areaBox(area) : null
  if (!ab) return null
  if (s.sx > ab.x1 - ab.x0 + EPS || s.sz > ab.z1 - ab.z0 + EPS) return null
  const [x, z] = at ?? s.position
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi))
  const inside = (q: Vec2): Vec2 => [
    cm(clamp(q[0], ab.x0 + s.sx / 2, ab.x1 - s.sx / 2)),
    cm(clamp(q[1], ab.z0 + s.sz / 2, ab.z1 - s.sz / 2)),
  ]
  const others = elements.filter((o) => o.type === 'parkingSpot' && o.id !== el.id && o.relations.hostId === el.relations.hostId)
  const free = (q: Vec2) => {
    const box = spotBox(el, q)
    return !others.some((o) => overlaps(box, spotBox(o)))
  }
  const want = inside([x, z])
  if (free(want)) return want
  // Over another vaga: stop against it instead (the side closest to where it was taken).
  let best: { q: Vec2; d: number } | null = null
  for (const o of others) {
    const ob = spotBox(o)
    const sides: Vec2[] = [
      [ob.x0 - s.sx / 2, want[1]],
      [ob.x1 + s.sx / 2, want[1]],
      [want[0], ob.z0 - s.sz / 2],
      [want[0], ob.z1 + s.sz / 2],
    ]
    for (const side of sides) {
      const q = inside(side)
      if (!free(q)) continue
      const d = Math.hypot(q[0] - x, q[1] - z)
      if (!best || d < best.d) best = { q, d }
    }
  }
  return best?.q ?? null
}

/** The estacionamento area under the point, if any. */
function parkingAt(p: Vec2): ElementRecord | undefined {
  return useEditorStore.getState().elements.find((e) => {
    if (e.type !== 'yard' || e.props.kind !== 'estacionamento') return false
    const v = registry.get('yard')?.geometry?.(e)?.vertices
    if (!v || v.length < 3) return false
    const xs = v.map((q) => q[0])
    const zs = v.map((q) => q[1])
    return p[0] >= Math.min(...xs) - 1e-6 && p[0] <= Math.max(...xs) + 1e-6 && p[1] >= Math.min(...zs) - 1e-6 && p[1] <= Math.max(...zs) + 1e-6
  })
}

/** The vaga a click at `click` would create (beside a neighbour, pushed inside), or why not. */
function spotDraft(kind: SpotKind, click: Vec2): { el: ReturnType<typeof parkingSpotModule.create> } | { error: string } {
  const store = useEditorStore.getState()
  // Vagas only go on an estacionamento (and are deleted with it).
  const area = parkingAt(click)
  if (!area) return { error: 'As vagas só podem ser colocadas dentro de uma área de estacionamento' }
  const same = store.elements.filter((e) => e.type === 'parkingSpot' && e.props.kind === kind).length
  const remembered = stickyProps('parkingSpot')
  const rotation = remembered.rotation ?? '0'
  const draft = (position: Vec2) =>
    parkingSpotModule.create({
      name: `${SPOT_KINDS[kind].label} ${same + 1}`,
      props: { rotation, kind, position },
      relations: { hostId: area.id },
      placement: { levelId: groundLevelId(), offset: 0 },
    })
  // Beside a neighbour if that fits; otherwise exactly where clicked; otherwise refuse.
  const options: Vec2[] = [...besideNeighbor(kind, isQuarterTurned(rotation), click), [cm(click[0]), cm(click[1])]]
  let at: Vec2 | null = null
  for (const o of options) {
    at = fitSpot({ ...draft(o), id: '__new__' } as ElementRecord, store.elements)
    if (at) break
  }
  if (!at) return { error: 'Não cabe aqui: a vaga ficaria por cima de outra ou para fora do estacionamento' }
  return { el: draft(at) }
}

function placeSpot(kind: SpotKind, click: Vec2) {
  const store = useEditorStore.getState()
  const r = spotDraft(kind, click)
  if ('error' in r) store.notify(r.error)
  else store.addElement(r.el)
}

const spotTool = (kind: SpotKind, label: string) => ({
  id: `spot.${kind}`,
  label,
  icon: `spot-${kind}`,
  elementType: 'parkingSpot',
  preview: (at: Vec2) => {
    const r = spotDraft(kind, at)
    return 'el' in r ? r.el : null
  },
  onPointerDown: (event: { snapped: Vec2 }) => {
    if (!acceptDrawClick(event.snapped, 250)) return
    placeSpot(kind, event.snapped)
  },
})

export const parkingSpotModule: ElementModule = {
  type: 'parkingSpot',
  label: 'Vaga',
  package: 'terreno',
  defaultProps: { kind: 'carro', position: [0, 0], rotation: '0' },
  stickyProps: ['rotation'],
  defaultName: () => 'Vaga',
  create: ({ props, name, relations, placement }) => ({
    type: 'parkingSpot',
    name: name ?? 'Vaga',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...parkingSpotModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? { levelId: groundLevelId(), offset: 0 },
  }),
  geometry: (el) => {
    const s = getSpotProps(el)
    const [x, z] = s.position
    return { vertices: rectangleFromCorners([x - s.sx / 2, z - s.sz / 2], [x + s.sx / 2, z + s.sz / 2]) }
  },
  fitPlacement: (el, elements) => {
    const p = fitSpot(el, elements)
    return p ? { ...el, props: { ...el.props, position: p } } : null
  },
  // Layout only: the floor is the estacionamento's.
  quantify: () => [],
  propertiesSchema: [
    {
      key: 'kind',
      label: 'Tipo',
      type: 'select',
      options: (Object.keys(SPOT_KINDS) as SpotKind[]).map((k) => ({
        value: k,
        label: `${SPOT_KINDS[k].label} (${String(SPOT_KINDS[k].width).replace('.', ',')} × ${String(SPOT_KINDS[k].depth).replace('.', ',')} m)`,
      })),
    },
  ],
  tools: [spotTool('carro', 'Vaga carro'), spotTool('moto', 'Vaga moto'), spotTool('bicicleta', 'Vaga bicicleta')],
  Render: memo(SpotMesh),
}
