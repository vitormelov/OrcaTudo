import { memo, useState, type ReactNode } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import type { ElementModule, ElementRenderProps, ToolPointerEvent } from '@/engine/types'
import { compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import {
  getWallProps,
  openingGaps,
  openingRange,
  projectOntoWall,
  wallNormal,
  wallYaw,
  type OpeningRange,
} from '@/geometry/wall'
import { useEditorStore } from '@/store/editorStore'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { formatNumber } from '@/utils/format'
import {
  elementClick,
  ghostMaterial,
  markDragEnd,
  materialKey,
  SelectionEdges,
} from '@/modules/shared'

export interface OpeningProps {
  width: number
  height: number
  sill: number
  offset: number
  color: string
  model: string
}

export function getOpeningProps(el: ElementRecord): OpeningProps {
  const isWindow = el.type === 'window'
  return {
    width: Number(el.props.width ?? (isWindow ? 1.2 : 0.8)),
    height: Number(el.props.height ?? (isWindow ? 1 : 2.1)),
    sill: isWindow ? Number(el.props.sill ?? 1) : 0,
    offset: Number(el.props.offset ?? 0.5),
    color: String(el.props.color ?? (isWindow ? '#93c5fd' : '#78716c')),
    model: String(el.props.model ?? (isWindow ? 'correr' : 'madeira')),
  }
}

/** Snap step for the clear distance to the nearest corner (m) */
const OPENING_STEP = 0.05

/** Other openings on the same wall, as center/half-width in meters along the wall. */
function neighbours(wallId: string, elements: ElementRecord[], length: number, excludeId?: string) {
  return elements
    .filter((e) => e.relations.hostId === wallId && e.id !== excludeId)
    .map((e) => {
      const op = getOpeningProps(e)
      return { center: op.offset * length, half: op.width / 2 }
    })
}

/**
 * Where an opening centered near `raw` should go: the clear distance to the nearest corner is
 * rounded to 5 cm (so "0,10 m do canto" is exact, and 0 means flush in the corner).
 * Returns null if it doesn't fit or would overlap another opening.
 */
export function fitOpening(
  raw: number,
  width: number,
  range: OpeningRange,
  others: { center: number; half: number }[],
): number | null {
  const half = width / 2
  const min = range.startFace + half
  const max = range.endFace - half
  if (max < min - 1e-9) return null
  const [gapStart, gapEnd] = openingGaps(raw, width, range)
  let c =
    gapStart <= gapEnd
      ? min + Math.max(0, Math.round(gapStart / OPENING_STEP) * OPENING_STEP)
      : max - Math.max(0, Math.round(gapEnd / OPENING_STEP) * OPENING_STEP)
  c = Math.max(min, Math.min(max, c))
  if (others.some((o) => Math.abs(o.center - c) < o.half + half - 1e-6)) return null
  return c
}

/** Moves an opening so its edge sits `gap` meters from the start (or end) corner. */
export function setOpeningGap(opening: ElementRecord, side: 'start' | 'end', gap: number) {
  const store = useEditorStore.getState()
  const wall = store.elements.find((e) => e.id === opening.relations.hostId)
  if (!wall) return
  const range = openingRange(wall, store.elements)
  const { width } = getOpeningProps(opening)
  const center =
    side === 'start' ? range.startFace + Math.max(0, gap) + width / 2 : range.endFace - Math.max(0, gap) - width / 2
  const min = range.startFace + width / 2
  const max = range.endFace - width / 2
  const c = Math.max(min, Math.min(max, center))
  const others = neighbours(wall.id, store.elements, range.length, opening.id)
  if (others.some((o) => Math.abs(o.center - c) < o.half + width / 2 - 1e-6)) {
    store.notify('Nessa posição a abertura encostaria em outra')
    return
  }
  store.updateElementProps(opening.id, { offset: c / range.length })
}

function placeOpeningOnWall(
  type: 'door' | 'window',
  wall: ElementRecord,
  clickPoint: Vec2,
) {
  const store = useEditorStore.getState()
  const mod = type === 'door' ? doorModule : windowModule
  const { width } = mod.defaultProps as { width: number }
  const w = getWallProps(wall)
  const range = openingRange(wall, store.elements)
  if (range.endFace - range.startFace < width) {
    store.notify('Parede curta demais para essa abertura')
    return
  }

  const proj = projectOntoWall(clickPoint, w.start, w.end)
  const center = fitOpening(proj.t * range.length, width, range, neighbours(wall.id, store.elements, range.length))
  if (center == null) {
    store.notify('Já existe uma abertura nesse trecho da parede')
    return
  }

  const count = store.elements.filter((e) => e.type === type).length + 1
  store.addElement(
    mod.create({
      name: mod.defaultName(count),
      props: { offset: center / range.length },
      relations: { hostId: wall.id },
      placement: { ...wall.placement },
    }),
  )
}

function Part({
  position,
  size,
  color,
  selected,
  ghost,
  opacity = 1,
  metalness = 0.05,
}: {
  position: [number, number, number]
  size: [number, number, number]
  color: string
  selected: boolean
  ghost?: boolean
  opacity?: number
  metalness?: number
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        key={materialKey(ghost)}
        color={color}
        roughness={0.55}
        metalness={metalness}
        {...ghostMaterial(ghost, opacity)}
      />
      {selected && <SelectionEdges />}
    </mesh>
  )
}

function OpeningMesh({
  element,
  selected,
  ghost,
  onSelect,
  kind,
}: ElementRenderProps & { kind: 'door' | 'window' }) {
  const host = useEditorStore((s) => s.elements.find((e) => e.id === element.relations.hostId))
  const hostBaseY = useElementBaseY(host ?? element)
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const [dragging, setDragging] = useState(false)
  if (!host) return null

  const w = getWallProps(host)
  const op = getOpeningProps(element)
  const x = w.start[0] + (w.end[0] - w.start[0]) * op.offset
  const z = w.start[1] + (w.end[1] - w.start[1]) * op.offset
  const yaw = wallYaw(w.start, w.end)
  const y = hostBaseY + op.sill + op.height / 2
  const depth = w.thickness + 0.02
  const f = 0.05 // frame profile
  const common = { selected, ghost }

  let parts: ReactNode
  if (kind === 'door') {
    const frame = '#e7e5e4'
    parts = (
      <>
        <Part {...common} position={[0, 0, -op.width / 2 + f / 2]} size={[depth, op.height, f]} color={frame} />
        <Part {...common} position={[0, 0, op.width / 2 - f / 2]} size={[depth, op.height, f]} color={frame} />
        <Part {...common} position={[0, op.height / 2 - f / 2, 0]} size={[depth, f, op.width]} color={frame} />
        <Part
          {...common}
          position={[0, -f / 2, 0]}
          size={[0.04, op.height - f, op.width - 2 * f]}
          color={op.color}
        />
        <Part
          {...common}
          position={[0, 0, op.width / 2 - f - 0.1]}
          size={[0.1, 0.03, 0.12]}
          color="#a8a29e"
          metalness={0.8}
        />
      </>
    )
  } else {
    const frame = '#f1f5f9'
    parts = (
      <>
        <Part {...common} position={[0, 0, -op.width / 2 + f / 2]} size={[0.08, op.height, f]} color={frame} metalness={0.4} />
        <Part {...common} position={[0, 0, op.width / 2 - f / 2]} size={[0.08, op.height, f]} color={frame} metalness={0.4} />
        <Part {...common} position={[0, op.height / 2 - f / 2, 0]} size={[0.08, f, op.width]} color={frame} metalness={0.4} />
        <Part {...common} position={[0, -op.height / 2 + f / 2, 0]} size={[0.08, f, op.width]} color={frame} metalness={0.4} />
        {op.model === 'correr' && (
          <Part {...common} position={[0, 0, 0]} size={[0.08, op.height - 2 * f, 0.04]} color={frame} metalness={0.4} />
        )}
        {op.model === 'maxim_ar' && (
          <Part {...common} position={[0, 0, 0]} size={[0.08, 0.04, op.width - 2 * f]} color={frame} metalness={0.4} />
        )}
        <Part
          {...common}
          position={[0, 0, 0]}
          size={[0.02, op.height - 2 * f, op.width - 2 * f]}
          color={op.color}
          opacity={0.4}
          metalness={0.3}
        />
        <Part
          {...common}
          position={[0, -op.height / 2 - 0.015, 0]}
          size={[w.thickness + 0.06, 0.03, op.width + 0.06]}
          color="#d6d3d1"
        />
      </>
    )
  }

  const canDrag = () => !ghost && useEditorStore.getState().activeToolId === 'select'

  /** Select tool: press and drag slides the opening along its wall. */
  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.nativeEvent.button !== 0 || e.nativeEvent.shiftKey || !canDrag()) return
    e.stopPropagation()
    const store = useEditorStore.getState()
    store.selectOne(element.id)

    const wall = host
    const before = structuredClone(store.elements)
    const width = op.width
    const n = wallNormal(w.start, w.end)
    const wallPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      new THREE.Vector3(n[0], 0, n[1]),
      new THREE.Vector3(w.start[0], y, w.start[1]),
    )
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y)
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const hit = new THREE.Vector3()
    let moved = false

    const onMove = (ev: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect()
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      // Looking down (planta) the wall plane is edge-on, so use a horizontal plane instead.
      const plane = Math.abs(raycaster.ray.direction.y) > 0.5 ? floorPlane : wallPlane
      if (!raycaster.ray.intersectPlane(plane, hit)) return
      const s = useEditorStore.getState()
      const range = openingRange(wall, s.elements)
      const raw = projectOntoWall([hit.x, hit.z], w.start, w.end).t * range.length
      const c = fitOpening(raw, width, range, neighbours(wall.id, s.elements, range.length, element.id))
      if (c == null) return
      const offset = c / range.length
      const current = Number(s.elements.find((el) => el.id === element.id)?.props.offset)
      if (Math.abs(offset - current) < 1e-9) return
      s.previewElementProps(element.id, { offset })
      moved = true
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      gl.domElement.style.cursor = ''
      setDragging(false)
      if (moved) {
        useEditorStore.getState().commitPreview(before)
        markDragEnd()
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    gl.domElement.style.cursor = 'grabbing'
    setDragging(true)
  }

  return (
    <>
      <group
        position={[x, y, z]}
        rotation={[0, yaw, 0]}
        onClick={elementClick(element.id, onSelect, ghost)}
        onPointerDown={onPointerDown}
        onPointerOver={() => {
          if (canDrag()) gl.domElement.style.cursor = 'grab'
        }}
        onPointerOut={() => {
          if (!dragging) gl.domElement.style.cursor = ''
        }}
        userData={{ elementId: element.id }}
      >
        {parts}
      </group>
      {(selected || dragging) && !ghost && (
        <OpeningDims wall={host} opening={element} labelY={y + op.height / 2 + 0.2} />
      )}
    </>
  )
}

/** Clear distances from the opening to each corner, drawn along the wall above it. */
function OpeningDims({ wall, opening, labelY }: { wall: ElementRecord; opening: ElementRecord; labelY: number }) {
  const elements = useEditorStore((s) => s.elements)
  const w = getWallProps(wall)
  const range = openingRange(wall, elements)
  const op = getOpeningProps(opening)
  const center = op.offset * range.length
  const [gapStart, gapEnd] = openingGaps(center, op.width, range)
  const at = (along: number): [number, number, number] => [
    w.start[0] + ((w.end[0] - w.start[0]) * along) / range.length,
    labelY,
    w.start[1] + ((w.end[1] - w.start[1]) * along) / range.length,
  ]
  const spans: [number, number, number][] = [
    [range.startFace, center - op.width / 2, gapStart],
    [center + op.width / 2, range.endFace, gapEnd],
  ]
  return (
    <group>
      {spans.map(([a, b, gap], i) => (
        <group key={i}>
          <Line points={[at(a), at(b)]} color="#d97706" lineWidth={1.5} raycast={() => null} />
          <Html position={at((a + b) / 2)} center zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
            <div className="whitespace-nowrap rounded-md bg-amber-600 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white shadow">
              {gap < 0.005 ? 'no canto' : `${formatNumber(gap)} m`}
            </div>
          </Html>
        </group>
      ))}
    </group>
  )
}

const DoorRender = memo(function DoorRender(props: ElementRenderProps) {
  return <OpeningMesh {...props} kind="door" />
})

const WindowRender = memo(function WindowRender(props: ElementRenderProps) {
  return <OpeningMesh {...props} kind="window" />
})

function findWallAtPoint(point: Vec2, elements: ElementRecord[], levelId: string | null): ElementRecord | null {
  let best: ElementRecord | null = null
  let bestDist = 0.4
  for (const el of elements) {
    if (el.type !== 'wall' || el.placement.levelId !== levelId) continue
    const w = getWallProps(el)
    const proj = projectOntoWall(point, w.start, w.end)
    if (proj.dist < bestDist) {
      bestDist = proj.dist
      best = el
    }
  }
  return best
}

function openingTool(type: 'door' | 'window') {
  return (event: ToolPointerEvent) => {
    const store = useEditorStore.getState()
    let wall: ElementRecord | null = null
    if (event.elementId) {
      const el = store.elements.find((e) => e.id === event.elementId)
      if (el?.type === 'wall') wall = el
    }
    // Use the raw click point (not the grid) so the opening lands where the user clicked.
    const clickPoint: Vec2 = [event.point[0], event.point[2]]
    if (!wall) wall = findWallAtPoint(clickPoint, store.elements, store.activeLevelId)
    if (!wall) {
      store.notify('Clique sobre uma parede')
      return
    }
    placeOpeningOnWall(type, wall, clickPoint)
  }
}

export const doorModule: ElementModule = {
  type: 'door',
  label: 'Porta',
  package: 'arquitetura',
  defaultProps: {
    width: 0.8,
    height: 2.1,
    sill: 0,
    offset: 0.5,
    color: '#a16207',
    model: 'madeira',
  },
  defaultName: (i) => `Porta ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'door',
    name: name ?? 'Porta',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...doorModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => {
    const op = getOpeningProps(el)
    return { height: op.height, thickness: op.width }
  },
  quantify: (el, ctx) => {
    const op = getOpeningProps(el)
    return compactLines([
      op.model === 'aluminio'
        ? lineFromCatalog(ctx.catalog, '07.001.010', op.width * op.height, 'porta', el.id, el.type)
        : lineFromCatalog(ctx.catalog, '07.001.001', 1, 'porta', el.id, el.type),
    ])
  },
  propertiesSchema: [
    {
      key: 'model',
      label: 'Modelo',
      type: 'select',
      options: [
        { value: 'madeira', label: 'Madeira interna (un)' },
        { value: 'aluminio', label: 'Alumínio de abrir (m²)' },
      ],
    },
    { key: 'width', label: 'Largura', type: 'number', unit: 'm', min: 0.6, max: 2.4, step: 0.05 },
    { key: 'height', label: 'Altura', type: 'number', unit: 'm', min: 1.8, max: 2.6, step: 0.05 },
    { key: 'color', label: 'Cor', type: 'color' },
  ],
  tools: [
    {
      id: 'door.place',
      label: 'Porta',
      icon: 'door',
      elementType: 'door',
      onPointerDown: openingTool('door'),
    },
  ],
  Render: DoorRender,
}

export const windowModule: ElementModule = {
  type: 'window',
  label: 'Janela',
  package: 'arquitetura',
  defaultProps: {
    width: 1.2,
    height: 1.0,
    sill: 1.1,
    offset: 0.5,
    color: '#93c5fd',
    model: 'correr',
  },
  defaultName: (i) => `Janela ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'window',
    name: name ?? 'Janela',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...windowModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => {
    const op = getOpeningProps(el)
    return { height: op.height, thickness: op.width }
  },
  quantify: (el, ctx) => {
    const op = getOpeningProps(el)
    const code = op.model === 'maxim_ar' ? '07.010.010' : '07.010.001'
    return compactLines([
      lineFromCatalog(ctx.catalog, code, op.width * op.height, 'janela', el.id, el.type),
    ])
  },
  propertiesSchema: [
    {
      key: 'model',
      label: 'Modelo',
      type: 'select',
      options: [
        { value: 'correr', label: 'Alumínio de correr' },
        { value: 'maxim_ar', label: 'Alumínio maxim-ar' },
      ],
    },
    { key: 'width', label: 'Largura', type: 'number', unit: 'm', min: 0.4, max: 4, step: 0.05 },
    { key: 'height', label: 'Altura', type: 'number', unit: 'm', min: 0.4, max: 2.2, step: 0.05 },
    { key: 'sill', label: 'Peitoril', type: 'number', unit: 'm', min: 0.2, max: 1.8, step: 0.05 },
    { key: 'color', label: 'Cor do vidro', type: 'color' },
  ],
  tools: [
    {
      id: 'window.place',
      label: 'Janela',
      icon: 'window',
      elementType: 'window',
      onPointerDown: openingTool('window'),
    },
  ],
  Render: WindowRender,
}
