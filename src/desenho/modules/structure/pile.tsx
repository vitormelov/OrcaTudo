import { memo } from 'react'
import { Line } from '@react-three/drei'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { acceptDrawClick } from '@/utils/drawGuard'
import { pointInPolygon } from '@/geometry/polygon'
import { formatNumber } from '@/utils/format'
import { PILE_DIAMETERS, pileCode } from '@/data/costCatalog'
import { elementClick, SELECTION_COLOR, SelectionEdges } from '@/modules/shared'
import { lookField, SurfaceMaterial } from '@/modules/appearance'
import { nextIndex } from '@/modules/drawing'
import { CODES } from '@/modules/structure/common'
import { footingFootprint, getFootingProps } from '@/modules/structure/footing'
import { defaultPileLayout } from '@/modules/structure/footingGeometry'
import { createId, stampMeta } from '@/utils/id'

export const PILE_COLOR = '#94a3b8'
const PILE_CONCRETE = '02.005.001'
const PILE_PUMP = '02.005.010'
const PILE_SPACER = '02.006.001'
/** Pile positions snap to this step, measured from the block center (m) */
const OFFSET_STEP = 0.05

export interface PileProps {
  /** Center in world X/Z */
  position: Vec2
  diameter: number
  length: number
  /** Length of the reinforcement cage from the top */
  rebarLength: number
}

export function getPileProps(el: ElementRecord): PileProps {
  const p = el.props
  return {
    position: (p.position as Vec2) ?? [0, 0],
    diameter: Number(p.diameter ?? 0.4),
    length: Number(p.length ?? 10),
    rebarLength: Number(p.rebarLength ?? 6),
  }
}

export function pileSpec(diameter: number) {
  return PILE_DIAMETERS.find((d) => Math.abs(d.d - diameter) < 1e-6) ?? PILE_DIAMETERS[1]
}

/** Extra concrete over the theoretical volume (sobreconsumo) */
const CONCRETE_OVERUSE = 1.1
/** Spacers: one ring of 4 rolletes every 1,5 m of cage */
const SPACER_STEP = 1.5
const SPACERS_PER_RING = 4

export function pileMeasures(el: ElementRecord) {
  const p = getPileProps(el)
  const spec = pileSpec(p.diameter)
  const rebar = Math.min(p.rebarLength, p.length)
  const volume = Math.PI * (p.diameter / 2) ** 2 * p.length
  return {
    ...p,
    rebar,
    steel: rebar * spec.steelKgPerM,
    spacers: SPACERS_PER_RING * Math.ceil(rebar / SPACER_STEP),
    volume,
    concrete: volume * CONCRETE_OVERUSE,
    code: pileCode(spec.d),
    // Soil the auger brings up
    spoil: volume,
  }
}

/** The block a pile belongs to (relations.hostId). */
export function pileHost(pile: ElementRecord, elements: ElementRecord[]) {
  return elements.find((e) => e.id === pile.relations.hostId && e.type === 'footing')
}

/** Pile center relative to its block's center (what the panel edits). */
export function pileOffset(pile: ElementRecord, host: ElementRecord | undefined): Vec2 {
  const p = getPileProps(pile).position
  const c = host ? getFootingProps(host).position : [0, 0]
  return [round3(p[0] - c[0]), round3(p[1] - c[1])]
}

/** The block whose footprint contains a point on the active level, if any. */
export function footingAt(point: Vec2, elements: ElementRecord[], levelId: string | null) {
  return elements.find((e) => {
    if (e.type !== 'footing' || e.placement.levelId !== levelId) return false
    const c = getFootingProps(e).position
    return pointInPolygon([point[0] - c[0], point[1] - c[1]], footingFootprint(e))
  })
}

/** Adds a pile to a block at a world point, with the current defaults (diameter, length…). */
export function addPile(host: ElementRecord, point: Vec2) {
  const store = useEditorStore.getState()
  const d = store.pileDefaults
  return store.addElement(
    pileModule.create({
      name: pileModule.defaultName(nextIndex('pile')),
      props: { position: [round3(point[0]), round3(point[1])], diameter: String(d.diameter), length: d.length, rebarLength: d.rebarLength },
      relations: { hostId: host.id },
      placement: { ...host.placement },
    }),
  )
}

/** Copies of a pile, each one `step` further along X/Y (one undo step). */
export function repeatPile(pile: ElementRecord, copies: number, step: Vec2) {
  const store = useEditorStore.getState()
  const p = getPileProps(pile)
  const start = nextIndex('pile')
  const batch = Array.from({ length: Math.max(0, Math.round(copies)) }, (_, i) =>
    pileModule.create({
      name: pileModule.defaultName(start + i),
      props: {
        ...pile.props,
        position: [round3(p.position[0] + step[0] * (i + 1)), round3(p.position[1] + step[1] * (i + 1))],
      },
      relations: { ...pile.relations },
      placement: { ...pile.placement },
    }),
  )
  if (batch.length) store.addElements(batch)
}

/**
 * Replaces a block's piles with the standard layout for `count` piles (spacing 3 diameters),
 * using the current defaults — one undo step.
 */
export function layoutPiles(host: ElementRecord, count: number) {
  const store = useEditorStore.getState()
  const d = store.pileDefaults
  const f = getFootingProps(host)
  const offsets = defaultPileLayout(count, d.diameter, f.shape, f.rotation)
  const kept = store.elements.filter((e) => !(e.type === 'pile' && e.relations.hostId === host.id))
  const start = kept.filter((e) => e.type === 'pile').length + 1
  const created: ElementRecord[] = offsets.map(([ox, oz], i) => ({
    ...pileModule.create({
      name: pileModule.defaultName(start + i),
      props: {
        position: [round3(f.position[0] + ox), round3(f.position[1] + oz)],
        diameter: String(d.diameter),
        length: d.length,
        rebarLength: d.rebarLength,
      },
      relations: { hostId: host.id },
      placement: { ...host.placement },
    }),
    id: createId(),
    meta: stampMeta(),
  }))
  store.setElements([...kept, ...created])
}

function PileMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const host = useEditorStore((s) => pileHost(element, s.elements))
  const p = getPileProps(element)
  // Starts at the bottom of its block; a loose pile starts 1m below the level.
  const top = host ? baseY - getFootingProps(host).depth : baseY - 1
  const r = p.diameter / 2
  const groundY = baseY + 0.013
  const circle = Array.from({ length: 21 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2
    return [p.position[0] + r * Math.cos(a), groundY, p.position[1] + r * Math.sin(a)] as [number, number, number]
  })
  return (
    <group>
      <mesh
        position={[p.position[0], top - p.length / 2, p.position[1]]}
        onClick={elementClick(element.id, onSelect, ghost)}
        userData={{ elementId: element.id }}
      >
        <cylinderGeometry args={[r, r, p.length, 24]} />
        <SurfaceMaterial kind="concreto" element={element} color={PILE_COLOR} roughness={0.95} ghost={ghost} />
        {selected && <SelectionEdges />}
      </mesh>
      {/* Buried: mark it on the ground so you can see and click where it is. */}
      {!ghost && (
        <Line
          points={circle}
          color={selected ? SELECTION_COLOR : '#64748b'}
          lineWidth={selected ? 2.5 : 1.2}
          raycast={() => null}
        />
      )}
    </group>
  )
}

export const pileModule: ElementModule = {
  type: 'pile',
  label: 'Estaca',
  package: 'estrutural',
  defaultProps: {
    position: [0, 0],
    diameter: '0.4',
    length: 10,
    rebarLength: 6,
  },
  defaultName: (i) => `E${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'pile',
    name: name ?? 'Estaca',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...pileModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => {
    const p = getPileProps(el)
    return { height: p.length, thickness: p.diameter }
  },
  quantify: (el, ctx) => {
    const m = pileMeasures(el)
    const f = (n: number) => formatNumber(n)
    const host = pileHost(el, ctx.elements)
    // Own budget category, apart from the block it supports.
    const line = (code: string, qty: number, why: string) =>
      because(lineFromCatalog(ctx.catalog, code, qty, 'estaca', el.id, el.type), why)
    const d = `Ø${Math.round(m.diameter * 100)}cm`
    return compactLines([
      line(m.code, m.length, `perfuração mecanizada ${d} × ${f(m.length)} m${host ? ` sob ${host.name}` : ''}`),
      line(PILE_CONCRETE, m.concrete, `${f(m.volume)} m³ da estaca + 10% de sobreconsumo`),
      line(PILE_PUMP, m.concrete, 'o concreto é bombeado pela haste da hélice'),
      line(CODES.steel, m.steel, `gaiola de ${f(m.rebar)} m no topo da estaca`),
      line(PILE_SPACER, m.spacers, `${SPACERS_PER_RING} roletes a cada ${f(SPACER_STEP)} m de gaiola`),
      line('02.003.001', 1, 'cortar o concreto do topo até a cota do fundo do bloco'),
    ])
  },
  propertiesSchema: [
    lookField,
    {
      key: 'diameter',
      label: 'Diâmetro',
      type: 'select',
      options: PILE_DIAMETERS.map(({ d }) => ({ value: String(d), label: `Ø ${Math.round(d * 100)} cm` })),
    },
    { key: 'length', label: 'Comprimento (altura)', type: 'number', unit: 'm', min: 3, max: 30, step: 0.5 },
    { key: 'rebarLength', label: 'Comprimento armado (gaiola)', type: 'number', unit: 'm', min: 1, max: 30, step: 0.5 },
  ],
  tools: [
    {
      id: 'pile.place',
      label: 'Estaca',
      icon: 'pile',
      elementType: 'pile',
      /** Click inside a block to add a pile there; the tool stays on for more. */
      onPointerDown: (event) => {
        // Not the world grid (too coarse inside a block): the exact click, rounded to
        // 5cm from the block's center.
        const raw: Vec2 = [event.point[0], event.point[2]]
        if (!acceptDrawClick(raw, 150)) return
        const store = useEditorStore.getState()
        const host = footingAt(raw, store.elements, store.activeLevelId)
        if (!host) {
          store.notify('Clique dentro de um bloco para colocar a estaca')
          return
        }
        const c = getFootingProps(host).position
        const snap = (v: number) => Math.round(v / OFFSET_STEP) * OFFSET_STEP
        const point: Vec2 = [c[0] + snap(raw[0] - c[0]), c[1] + snap(raw[1] - c[1])]
        const d = store.pileDefaults.diameter
        const clash = store.elements.some(
          (e) =>
            e.type === 'pile' &&
            e.relations.hostId === host.id &&
            Math.hypot(getPileProps(e).position[0] - point[0], getPileProps(e).position[1] - point[1]) < d,
        )
        if (clash) {
          store.notify('Já há uma estaca nesse ponto — clique mais afastado')
          return
        }
        addPile(host, point)
      },
    },
  ],
  Render: memo(PileMesh),
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000
}
