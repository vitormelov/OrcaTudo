import { memo, useState } from 'react'
import * as THREE from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { wallYaw } from '@/geometry/wall'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, ghostMaterial, markDragEnd, materialKey, SelectionEdges } from '@/modules/shared'
import { SurfaceMaterial, lookField } from '@/modules/appearance'
import { formatNumber } from '@/utils/format'
import { getTapumeProps, openingOnTapume, tapumeOpenings } from '@/modules/site/tapume'
import { SiteLabel } from '@/modules/site/SiteLabel'

/*
 * Portão e porta do tapume: placed on a tapume stretch, they open a gap in it (the
 * tapume is billed without that width) and are billed one by one.
 */

export const OPENING_KINDS = {
  portao: { label: 'Portão', width: 4, code: { compensado: '01.002.010', metalico: '01.002.012' } },
  porta: { label: 'Porta', width: 1, code: { compensado: '01.002.011', metalico: '01.002.013' } },
} as const
type GateMaterial = 'compensado' | 'metalico'
const gateMaterial = (el: ElementRecord): GateMaterial => (el.props.material === 'metalico' ? 'metalico' : 'compensado')
export type OpeningKind = keyof typeof OPENING_KINDS

/** Farthest a click may be from the tapume to land on it, m */
const REACH = 2

const pointAt = (a: Vec2, b: Vec2, len: number, d: number): Vec2 => [
  a[0] + ((b[0] - a[0]) * d) / len,
  a[1] + ((b[1] - a[1]) * d) / len,
]

/** The tapume stretch closest to `p` (within REACH), with the distance along it. */
function nearestTapume(p: Vec2) {
  const store = useEditorStore.getState()
  let best: { tapume: ElementRecord; along: number; dist: number } | null = null
  for (const t of store.elements) {
    if (t.type !== 'tapume') continue
    const { start: a, end: b, length } = getTapumeProps(t)
    if (length < 0.1) continue
    const dx = (b[0] - a[0]) / length
    const dz = (b[1] - a[1]) / length
    const along = Math.min(Math.max((p[0] - a[0]) * dx + (p[1] - a[1]) * dz, 0), length)
    const q = pointAt(a, b, length, along)
    const dist = Math.hypot(p[0] - q[0], p[1] - q[1])
    if (dist <= REACH && (!best || dist < best.dist)) best = { tapume: t, along, dist }
  }
  return best
}

function openingDraft(kind: OpeningKind, p: Vec2, name = '') {
  const hit = nearestTapume(p)
  if (!hit) return null
  return tapumeOpeningModule.create({
    name,
    props: { kind, side: 0, at: Number(hit.along.toFixed(2)), width: OPENING_KINDS[kind].width, material: getTapumeProps(hit.tapume).material },
    relations: { hostId: hit.tapume.id },
    placement: { ...hit.tapume.placement },
  })
}

function placeOpening(kind: OpeningKind, p: Vec2) {
  const store = useEditorStore.getState()
  const hit = nearestTapume(p)
  if (!hit) {
    store.notify(`Clique em cima de um tapume para pôr ${kind === 'porta' ? 'a porta' : 'o portão'} (desenhe o tapume antes)`)
    return
  }
  const same = store.elements.filter((e) => e.type === 'tapumeOpening' && e.props.kind === kind).length
  const label = OPENING_KINDS[kind].label
  store.addElement(
    tapumeOpeningModule.create({
      name: same === 0 ? label : `${label} ${same + 1}`,
      // Same material as the tapume it opens in (can be changed in the panel).
      props: { kind, side: 0, at: Number(hit.along.toFixed(2)), width: OPENING_KINDS[kind].width, material: getTapumeProps(hit.tapume).material },
      relations: { hostId: hit.tapume.id },
      placement: { ...hit.tapume.placement },
    }),
  )
}

const openingTool = (kind: OpeningKind) => ({
  id: `tapume.${kind}`,
  label: OPENING_KINDS[kind].label,
  icon: `tapume-${kind}`,
  elementType: 'tapumeOpening',
  preview: (at: Vec2) => openingDraft(kind, at),
  onPointerDown: (event: { snapped: Vec2 }) => {
    if (!acceptDrawClick(event.snapped, 250)) return
    placeOpening(kind, event.snapped)
  },
})

function OpeningMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const host = useEditorStore((s) => s.elements.find((e) => e.id === element.relations.hostId))
  const baseY = useElementBaseY(element)
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const [dragging, setDragging] = useState(false)
  if (!host || host.type !== 'tapume') return null
  const span = openingOnTapume(element, host)
  if (!span) return null
  const height = span.height
  const mid = pointAt(span.a, span.b, span.length, span.at)
  const yaw = wallYaw(span.a, span.b)
  const porta = span.kind === 'porta'
  const metal = gateMaterial(element) === 'metalico'
  const frame = metal ? '#64748b' : '#5b4630'
  // Leaves: two for the portão, one for the porta (door height, tapume above it).
  const leafH = porta ? Math.min(2.1, height) : height - 0.05
  const leaves = porta ? 1 : 2
  const leafW = (span.width - 0.1) / leaves
  const plain = (color: string, metalness = 0) => (
    <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={metalness ? 0.4 : 0.85} metalness={metalness} {...ghostMaterial(ghost)} />
  )
  const leafMat = (
    <SurfaceMaterial
      kind={metal ? 'telha_metalica' : 'compensado'}
      element={element}
      color={metal ? '#94a3b8' : '#9a7445'}
      ghost={ghost}
      roughness={metal ? 0.45 : 0.85}
      metalness={metal ? 0.35 : 0}
    />
  )
  const canDrag = () => !ghost && useEditorStore.getState().activeToolId === 'select'

  /** Select tool: press and drag slides the portão/porta along its tapume. */
  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.nativeEvent.button !== 0 || e.nativeEvent.shiftKey || !canDrag()) return
    e.stopPropagation()
    const store = useEditorStore.getState()
    store.selectOne(element.id)
    const before = structuredClone(store.elements)
    const { a, b, length } = span
    const dir: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
    const y = baseY + 1
    const wallPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(-dir[1], 0, dir[0]), new THREE.Vector3(a[0], y, a[1]))
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y)
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const hit = new THREE.Vector3()
    // the others on this tapume: the opening stops against them
    const others = tapumeOpenings(host, store.elements.filter((o) => o.id !== element.id))
    let moved = false
    const onMove = (ev: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect()
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const plane = Math.abs(raycaster.ray.direction.y) > 0.5 ? floorPlane : wallPlane
      if (!raycaster.ray.intersectPlane(plane, hit)) return
      const half = span.width / 2
      let at = Math.min(Math.max((hit.x - a[0]) * dir[0] + (hit.z - a[1]) * dir[1], half), length - half)
      const current = Number(useEditorStore.getState().elements.find((x) => x.id === element.id)?.props.at)
      for (const o of others) {
        if (at - half < o.to && at + half > o.from) at = current < o.at ? o.from - half : o.to + half
      }
      if (at < half - 1e-6 || at > length - half + 1e-6) return
      if (others.some((o) => at - half < o.to - 1e-6 && at + half > o.from + 1e-6)) return
      at = Math.round(at * 100) / 100
      if (Math.abs(at - current) < 1e-9) return
      useEditorStore.getState().previewElementProps(element.id, { at })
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
    <group
      position={[mid[0], baseY, mid[1]]}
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
      {/* soleira: what shows in plan (the tapume itself is a thin line from above) */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[0.35, 0.04, span.width]} />
        {plain(porta ? '#0e7490' : '#b45309')}
        {selected && <SelectionEdges />}
      </mesh>
      {/* posts */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, height / 2, (s * (span.width - 0.05)) / 2]}>
          <boxGeometry args={[0.08, height, 0.05]} />
          {plain(frame, metal ? 0.6 : 0)}
        </mesh>
      ))}
      {/* leaves */}
      {Array.from({ length: leaves }, (_, i) => (
        <mesh key={i} position={[0, leafH / 2 + 0.02, -span.width / 2 + 0.05 + leafW * (i + 0.5)]}>
          <boxGeometry args={[0.04, leafH - 0.04, leafW - 0.02]} />
          {leafMat}
          {selected && <SelectionEdges />}
        </mesh>
      ))}
      {/* frame of each leaf and diagonal brace, so it reads as a gate from far away */}
      {Array.from({ length: leaves }, (_, i) => {
        const zc = -span.width / 2 + 0.05 + leafW * (i + 0.5)
        return (
          <group key={`d${i}`} position={[0.025, leafH / 2 + 0.02, zc]}>
            {[-1, 1].map((s) => (
              <mesh key={`h${s}`} position={[0, (s * (leafH - 0.1)) / 2, 0]}>
                <boxGeometry args={[0.012, 0.06, leafW - 0.04]} />
                {plain(frame, metal ? 0.6 : 0)}
              </mesh>
            ))}
            {[-1, 1].map((s) => (
              <mesh key={`v${s}`} position={[0, 0, (s * (leafW - 0.06)) / 2]}>
                <boxGeometry args={[0.012, leafH - 0.04, 0.05]} />
                {plain(frame, metal ? 0.6 : 0)}
              </mesh>
            ))}
            <mesh rotation={[Math.atan2(leafH - 0.1, leafW - 0.1) * (i % 2 ? -1 : 1), 0, 0]}>
              <boxGeometry args={[0.012, 0.06, Math.hypot(leafH - 0.1, leafW - 0.1)]} />
              {plain(frame, metal ? 0.6 : 0)}
            </mesh>
            {/* trinco */}
            <mesh position={[0.02, -0.05, (i % 2 ? -1 : 1) * (leafW / 2 - 0.12) * (porta ? 1 : -1)]}>
              <boxGeometry args={[0.03, 0.04, 0.16]} />
              {plain('#334155', 0.8)}
            </mesh>
          </group>
        )
      })}
      {/* tapume over the porta */}
      {porta && height - leafH > 0.05 && (
        <mesh position={[0, (leafH + height) / 2, 0]}>
          <boxGeometry args={[0.04, height - leafH, span.width - 0.1]} />
          {leafMat}
        </mesh>
      )}
      {!ghost && (
        <SiteLabel id={element.id} position={[0, height + 0.3, 0]}>
          <div className="whitespace-nowrap rounded bg-white/85 px-1 text-[10px] font-medium text-slate-700 shadow-sm">
            {element.name} · {formatNumber(span.width)} m
          </div>
        </SiteLabel>
      )}
    </group>
  )
}

export const tapumeOpeningModule: ElementModule = {
  type: 'tapumeOpening',
  label: 'Portão / porta do tapume',
  package: 'terreno',
  defaultProps: { kind: 'portao', side: 0, at: 0, width: 4, material: 'compensado' },
  stickyProps: [],
  defaultName: () => 'Portão',
  create: ({ props, name, relations, placement }) => ({
    type: 'tapumeOpening',
    name: name ?? 'Portão',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...tapumeOpeningModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? { levelId: '', offset: 0 },
  }),
  adjustProps: (el, patch) => {
    // Portão ↔ porta: take the usual width too.
    const kind = patch.kind as OpeningKind | undefined
    if (!kind || kind === el.props.kind || !(kind in OPENING_KINDS)) return patch
    return { width: OPENING_KINDS[kind].width, ...patch }
  },
  geometry: (el) => {
    const host = useEditorStore.getState().elements.find((e) => e.id === el.relations.hostId)
    const span = host?.type === 'tapume' ? openingOnTapume(el, host) : null
    if (!span) return { vertices: [] }
    const { a, b, length } = span
    return { vertices: [pointAt(a, b, length, span.from), pointAt(a, b, length, span.to)] }
  },
  quantify: (el, ctx) => {
    const kind: OpeningKind = el.props.kind === 'porta' ? 'porta' : 'portao'
    const k = OPENING_KINDS[kind]
    const mat = gateMaterial(el)
    const width = Number(el.props.width ?? k.width)
    const host = ctx.elements.find((e) => e.id === el.relations.hostId)
    const line = lineFromCatalog(ctx.catalog, k.code[mat], 1, 'preliminares', el.id, el.type)
    return compactLines([
      line
        ? {
            ...because(line, `${k.label.toLowerCase()} ${mat === 'metalico' ? (kind === 'porta' ? 'metálica' : 'metálico') : 'de compensado'} de ${formatNumber(width)} m no ${host?.name ?? 'tapume'}`)!,
            primary: true,
          }
        : null,
    ])
  },
  propertiesSchema: [
    {
      key: 'kind',
      label: 'Tipo',
      type: 'select',
      options: [
        { value: 'portao', label: 'Portão (pessoas, materiais e caminhões)' },
        { value: 'porta', label: 'Porta (só pedestres)' },
      ],
    },
    {
      key: 'material',
      label: 'Material',
      type: 'select',
      options: [
        { value: 'compensado', label: 'Chapa compensada (madeira)' },
        { value: 'metalico', label: 'Telha metálica com quadro de aço' },
      ],
    },
    { key: 'width', label: 'Largura do vão', type: 'number', unit: 'm', min: 0.6, max: 12, step: 0.1 },
    { key: 'at', label: 'Posição no tapume (do início do trecho ao meio)', type: 'number', unit: 'm', min: 0, max: 500, step: 0.1 },
    lookField,
  ],
  tools: [openingTool('portao'), openingTool('porta')],
  Render: memo(OpeningMesh),
}
