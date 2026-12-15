import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { ElementModule, ElementRenderProps, ToolDefinition } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, ghostMaterial, materialKey, SelectionEdges } from '@/modules/shared'
import { chainClick } from '@/modules/drawing'
import { defaultPlacement } from '@/utils/levels'
import { formatNumber } from '@/utils/format'
import { getWallProps } from '@/geometry/wall'
import { MepPointModel } from '@/modules/mep/models'
import {
  MEP_SYSTEMS,
  MEP_SYSTEM_IDS,
  mepPointCode,
  mepPointToolId,
  mepRunCode,
  mepRunToolId,
  type MepPointKind,
  type MepRunKind,
  type MepSystemId,
} from '@/data/mepCatalog'

/*
 * Instalações: points (one click: tomada, registro, câmera, extintor…) and runs (drawn segment
 * by segment: eletroduto, tubo, cabo…), each of one system (elétrica, hidráulica…), at a
 * height above its level's floor. Budget: one composition per point, metres per run.
 */

const num = (v: unknown) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null)
const sysOf = (v: unknown): MepSystemId => (MEP_SYSTEM_IDS.includes(v as MepSystemId) ? (v as MepSystemId) : 'eletrica')

export function getMepPoint(el: ElementRecord) {
  const p = el.props
  const system = sysOf(p.system)
  const kinds = MEP_SYSTEMS[system].points as MepPointKind[]
  const kind = kinds.find((k) => k.id === p.kind) ?? kinds[0]
  return {
    system,
    kind,
    position: (p.position as Vec2) ?? [0, 0],
    height: num(p.height) ?? kind.height,
  }
}

export function getMepRun(el: ElementRecord) {
  const p = el.props
  const system = sysOf(p.system)
  const kinds = MEP_SYSTEMS[system].runs as MepRunKind[]
  const kind = kinds.find((k) => k.id === p.kind) ?? kinds[0]
  const start = (p.start as Vec2) ?? [0, 0]
  const end = (p.end as Vec2) ?? [1, 0]
  const height = num(p.height) ?? kind.height
  // A run may go up or down (prumada): its end is at another height.
  const endHeight = num(p.endHeight) ?? height
  const length = Math.hypot(end[0] - start[0], end[1] - start[1], endHeight - height)
  return { system, kind, start, end, height, endHeight, length }
}

const SIZE: Record<MepPointKind['shape'], [number, number, number]> = {
  caixa: [0.12, 0.12, 0.06],
  teto: [0.3, 0.05, 0.3],
  armario: [0.6, 0.8, 0.2],
  piso: [0.35, 0.06, 0.35],
  tanque: [1.2, 0.9, 1.2],
  aparelho: [0.8, 0.3, 0.25],
  mastro: [0.08, 2, 0.08],
}

/** Devices that hang on a wall (turned to face out of it); the rest stand free. */
const onWall = (k: MepPointKind) => k.id === 'vaso' || k.shape === 'caixa' || k.shape === 'armario' || (k.shape === 'aparelho' && k.height > 0)

/**
 * Where a wall device clicked at `at` lands: on the face of the nearest wall of the active
 * level (within 60 cm), turned to face out of it, on the side that was clicked.
 */
export function wallMount(at: Vec2): { position: Vec2; rotation: number } | null {
  const s = useEditorStore.getState()
  let best: { d: number; position: Vec2; rotation: number } | null = null
  for (const el of s.elements) {
    if (el.type !== 'wall' || el.placement.levelId !== s.activeLevelId) continue
    const w = getWallProps(el)
    const dx = w.end[0] - w.start[0]
    const dz = w.end[1] - w.start[1]
    const len2 = dx * dx + dz * dz
    if (len2 < 1e-6) continue
    const t = Math.max(0, Math.min(1, ((at[0] - w.start[0]) * dx + (at[1] - w.start[1]) * dz) / len2))
    const px = w.start[0] + dx * t
    const pz = w.start[1] + dz * t
    const d = Math.hypot(at[0] - px, at[1] - pz)
    if (d > 0.6 + w.thickness / 2 || (best && d >= best.d)) continue
    const len = Math.sqrt(len2)
    let nx = -dz / len
    let nz = dx / len
    if ((at[0] - px) * nx + (at[1] - pz) * nz < 0) {
      nx = -nx
      nz = -nz
    }
    const h = w.thickness / 2
    const r = Math.round(((Math.atan2(nx, nz) * 180) / Math.PI) * 100) / 100
    best = { d, position: [Math.round((px + nx * h) * 1000) / 1000, Math.round((pz + nz * h) * 1000) / 1000], rotation: r }
  }
  return best ? { position: best.position, rotation: best.rotation } : null
}

function PointMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const m = getMepPoint(element)
  const color = MEP_SYSTEMS[m.system].color
  const rot = (Number(element.props.rotation ?? 0) * Math.PI) / 180
  const inner = useRef<THREE.Group>(null)
  const [box, setBox] = useState<{ size: THREE.Vector3; center: THREE.Vector3 } | null>(null)
  // Selection box and click target: the model's own bounds (local frame).
  useLayoutEffect(() => {
    const g = inner.current
    if (!g) return
    g.updateMatrixWorld(true)
    const inv = g.matrixWorld.clone().invert()
    const b = new THREE.Box3()
    g.traverse((o) => {
      const geo = (o as THREE.Mesh).geometry
      if (!geo) return
      if (!geo.boundingBox) geo.computeBoundingBox()
      b.union(geo.boundingBox!.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)))
    })
    if (!b.isEmpty()) setBox({ size: b.getSize(new THREE.Vector3()).addScalar(0.02), center: b.getCenter(new THREE.Vector3()) })
  }, [m.kind.id])
  // the plan symbol only in planta: in 3D the model speaks for itself
  const plan = useEditorStore((st) => st.viewMode === 'planta')
  const planRing = plan && m.kind.shape !== 'piso' && m.kind.shape !== 'tanque'
  return (
    <group
      position={[m.position[0], baseY + m.height, m.position[1]]}
      rotation={[0, rot, 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      <group ref={inner}>
        <MepPointModel kind={m.kind.id} color={color} ghost={ghost} />
      </group>
      {box && (
        <mesh position={box.center}>
          <boxGeometry args={[box.size.x, box.size.y, box.size.z]} />
          <meshBasicMaterial visible={false} />
          {selected && <SelectionEdges />}
        </mesh>
      )}
      {/* plan symbol: a small ring in the system's colour on the floor, readable from above */}
      {planRing && (
        <mesh position={[0, -m.height + 0.015, 0.06]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[0.07, 0.1, 24]} />
          <meshBasicMaterial color={color} transparent opacity={ghost ? 0.15 : 0.75} />
        </mesh>
      )}
    </group>
  )
}

/** Orientation of a run: local +Y along the run, local +Z up (open side of trays). */
function useRunFrame(r: ReturnType<typeof getMepRun>) {
  return useMemo(() => {
    const a = new THREE.Vector3(r.start[0], r.height, r.start[1])
    const b = new THREE.Vector3(r.end[0], r.endHeight, r.end[1])
    const dir = b.clone().sub(a)
    const len = dir.length()
    dir.normalize()
    const ref = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const side = new THREE.Vector3().crossVectors(dir, ref).normalize()
    const up = new THREE.Vector3().crossVectors(side, dir).normalize()
    const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, dir, up))
    return { mid: a.add(b).multiplyScalar(0.5), quat, len }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.start[0], r.start[1], r.end[0], r.end[1], r.height, r.endHeight])
}

/** Corrugated conduit: a ring every 3,5 cm (one instanced mesh). */
function Ribs({ len, radius, color, ghost }: { len: number; radius: number; color: string; ghost?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const count = Math.min(600, Math.max(1, Math.floor(len / 0.035)))
  useLayoutEffect(() => {
    const im = ref.current
    if (!im) return
    const mtx = new THREE.Matrix4()
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))
    const one = new THREE.Vector3(1, 1, 1)
    for (let i = 0; i < count; i++) {
      mtx.compose(new THREE.Vector3(0, -len / 2 + (i + 0.5) * (len / count), 0), q, one)
      im.setMatrixAt(i, mtx)
    }
    im.instanceMatrix.needsUpdate = true
  }, [count, len])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} key={count}>
      <torusGeometry args={[radius, radius * 0.16, 6, 14]} />
      <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={0.5} {...ghostMaterial(ghost)} />
    </instancedMesh>
  )
}

/** Positions along the run every `step` m (both ends included) */
function stations(len: number, step: number) {
  const n = Math.max(1, Math.round(len / step))
  return Array.from({ length: n + 1 }, (_, i) => -len / 2 + (i * len) / n)
}

function RunMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const r = getMepRun(element)
  const { mid, quat, len } = useRunFrame(r)
  const levels = useEditorStore((s) => s.levels)
  const story = levels.find((l) => l.id === element.placement.levelId)?.height ?? 3
  const look = r.kind.look
  const color = r.kind.color
  const metal = look === 'calha' || look === 'meia_cana' || look === 'duto' || look === 'cabo' || r.kind.id.startsWith('cobre')
  const mat = (c = color, o: { metal?: number; rough?: number } = {}) => (
    <meshStandardMaterial
      key={materialKey(ghost)}
      color={c}
      metalness={o.metal ?? (metal ? 0.3 : 0.05)}
      roughness={o.rough ?? (metal ? 0.42 : look === 'isolado' ? 0.95 : 0.45)}
      side={look === 'meia_cana' ? THREE.DoubleSide : THREE.FrontSide}
      {...ghostMaterial(ghost)}
    />
  )
  const radius = Math.max(r.kind.diameter / 2, look === 'cabo' ? 0.006 : 0.012)
  const horizontal = Math.abs(r.endHeight - r.height) < 1e-3
  // Hangers (tirantes) from the slab above, for trays and ducts.
  const rodTop = story - r.height
  const hangers = (look === 'calha' || look === 'duto') && horizontal && rodTop > 0.05
  let body: React.ReactNode
  if (look === 'calha') {
    const w = r.kind.diameter
    const h = 0.05
    body = (
      <>
        <mesh>
          <boxGeometry args={[w, len, 0.003]} />
          {mat()}
          {selected && <SelectionEdges />}
        </mesh>
        {[-w / 2, w / 2].map((x) => (
          <mesh key={x} position={[x, 0, h / 2]}>
            <boxGeometry args={[0.003, len, h]} />
            {mat()}
          </mesh>
        ))}
        {/* furação da eletrocalha perfurada */}
        {stations(len, 0.1).slice(1, -1).map((y) => (
          <mesh key={y} position={[0, y, 0.002]}>
            <boxGeometry args={[w * 0.5, 0.02, 0.002]} />
            {mat('#6b7280', { metal: 0.3, rough: 0.6 })}
          </mesh>
        ))}
      </>
    )
  } else if (look === 'meia_cana') {
    const R = r.kind.diameter
    body = (
      <mesh position={[0, 0, R]}>
        <cylinderGeometry args={[R, R, len, 20, 1, true, Math.PI / 2, Math.PI]} />
        {mat()}
        {selected && <SelectionEdges />}
      </mesh>
    )
  } else if (look === 'duto') {
    const w = r.kind.diameter
    const h = w * 0.67
    body = (
      <>
        <mesh>
          <boxGeometry args={[w, len, h]} />
          {mat()}
          {selected && <SelectionEdges />}
        </mesh>
        {stations(len, 1.2).map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <boxGeometry args={[w + 0.03, 0.025, h + 0.03]} />
            {mat('#9ca3af')}
          </mesh>
        ))}
      </>
    )
  } else {
    body = (
      <>
        <mesh>
          <cylinderGeometry args={[radius * (look === 'corrugado' ? 0.92 : 1), radius * (look === 'corrugado' ? 0.92 : 1), len, 14]} />
          {mat()}
          {selected && <SelectionEdges />}
        </mesh>
        {look === 'corrugado' && <Ribs len={len} radius={radius * 0.95} color={color} ghost={ghost} />}
        {/* luvas: rigid pipes come in 3 m bars, joined by couplings; also at both ends */}
        {look === 'rigido' &&
          stations(len, 3).map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <cylinderGeometry args={[radius * 1.22, radius * 1.22, Math.max(0.03, radius * 2.2), 14]} />
              {mat()}
            </mesh>
          ))}
        {/* frigorígena: as pontas de cobre saem do isolamento */}
        {look === 'isolado' &&
          [-1, 1].map((sgn) => (
            <mesh key={sgn} position={[radius * 0.35, (sgn * len) / 2 + sgn * 0.02, 0]}>
              <cylinderGeometry args={[0.005, 0.005, 0.04, 8]} />
              {mat('#c27a3e', { metal: 0.4, rough: 0.35 })}
            </mesh>
          ))}
      </>
    )
  }
  return (
    <group position={[0, baseY, 0]} onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
      <group position={mid} quaternion={quat}>
        {body}
      </group>
      {hangers &&
        stations(len, 1.5).map((t, i) => {
          const k = (t + len / 2) / len
          const x = r.start[0] + (r.end[0] - r.start[0]) * k
          const z = r.start[1] + (r.end[1] - r.start[1]) * k
          const y0 = r.height + (look === 'duto' ? r.kind.diameter * 0.33 : 0.05)
          return (
            <mesh key={i} position={[x, (y0 + story) / 2, z]}>
              <cylinderGeometry args={[0.004, 0.004, Math.max(0.01, story - y0), 6]} />
              {mat('#9ca3af', { metal: 0.3, rough: 0.4 })}
            </mesh>
          )
        })}
    </group>
  )
}

/** "Tomada alta 2P+T 20 A (2,20 m)" → "Tomada alta": up to the first number, bracket or "com". */
function shortName(label: string) {
  const words: string[] = []
  for (const w of label.split(' ')) {
    if (/\d|\(/.test(w) || ['com', 'no', 'para', '—'].includes(w)) break
    words.push(w)
  }
  return words.join(' ') || label
}

/** "Tomada baixa 3": one after the highest number already used with this name. */
function numbered(base: string) {
  let n = 0
  for (const e of useEditorStore.getState().elements) {
    if (!e.name.startsWith(base + ' ')) continue
    const m = /^(\d+)$/.exec(e.name.slice(base.length + 1))
    if (m) n = Math.max(n, Number(m[1]))
  }
  return `${base} ${n + 1}`
}

const MEP_SHORT_LABEL: Record<MepSystemId, string> = {
  eletrica: 'elétrico', hidraulica: 'hidráulico', sanitario: 'esgoto', pluvial: 'pluvial', climatizacao: 'climatização',
  cftv: 'CFTV', incendio: 'incêndio', som: 'som', dados: 'dados', spda: 'SPDA', gas: 'gás', seguranca: 'segurança',
}

const systemOptions = MEP_SYSTEM_IDS.map((s) => ({ value: s, label: MEP_SYSTEMS[s].label }))

function placeOn(): ElementRecord['placement'] {
  return defaultPlacement(useEditorStore.getState().activeLevelId ?? '')
}

export const mepPointModule: ElementModule = {
  type: 'mepPoint',
  label: 'Ponto de instalação',
  package: 'instalacoes',
  defaultProps: { system: 'eletrica', kind: 'tomada', position: [0, 0] },
  defaultName: (i) => `Ponto ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'mepPoint',
    name: name ?? 'Ponto',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...mepPointModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? placeOn(),
  }),
  adjustProps: (el, patch) => {
    // Another system or kind: its own default height (unless one is given).
    if (patch.system && patch.system !== el.props.system) {
      const k = MEP_SYSTEMS[sysOf(patch.system)].points[0] as MepPointKind
      return { kind: k.id, height: k.height, ...patch }
    }
    if (patch.kind && patch.kind !== el.props.kind && patch.height == null) {
      const k = (MEP_SYSTEMS[getMepPoint(el).system].points as MepPointKind[]).find((x) => x.id === patch.kind)
      if (k) return { height: k.height, ...patch }
    }
    return patch
  },
  geometry: (el) => {
    const m = getMepPoint(el)
    const [w, , d] = SIZE[m.kind.shape]
    const [x, z] = m.position
    return { vertices: [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]] }
  },
  quantify: (el, ctx) => {
    const m = getMepPoint(el)
    const line = because(
      lineFromCatalog(ctx.catalog, mepPointCode(m.system, m.kind.id), 1, `inst_${m.system}`, el.id, el.type),
      `${el.name}: ${m.kind.label}, a ${formatNumber(m.height, 2)} m do piso`,
    )
    return compactLines([line ? { ...line, primary: true } : null])
  },
  propertiesSchema: [
    { key: 'system', label: 'Sistema', type: 'select', options: systemOptions },
    {
      key: 'kind',
      label: 'Tipo',
      type: 'select',
      options: (el) => (MEP_SYSTEMS[getMepPoint(el).system].points as MepPointKind[]).map((k) => ({ value: k.id, label: k.label })),
    },
    { key: 'height', label: 'Altura do piso', type: 'number', unit: 'm', min: -5, max: 20, step: 0.05 },
    { key: 'rotation', label: 'Giro (para onde a frente aponta)', type: 'number', unit: '°', min: -360, max: 360, step: 15 },
  ],
  tools: MEP_SYSTEM_IDS.flatMap((s) =>
    (MEP_SYSTEMS[s].points as MepPointKind[]).map((k): ToolDefinition => {
      const props = (at: Vec2) => {
        const wall = onWall(k) ? wallMount(at) : null
        return { system: s, kind: k.id, height: k.height, position: wall?.position ?? at, rotation: wall?.rotation ?? 0 }
      }
      return {
        id: mepPointToolId(s, k.id),
        label: k.label,
        icon: `mep-${s}`,
        elementType: 'mepPoint',
        preview: (at) => mepPointModule.create({ props: props(at) }),
        onPointerDown: (event) => {
          if (!acceptDrawClick(event.snapped, 200)) return
          useEditorStore.getState().addElement(mepPointModule.create({ name: numbered(shortName(k.label)), props: props(event.snapped) }))
        },
      }
    }),
  ),
  Render: memo(PointMesh),
}

export const mepRunModule: ElementModule = {
  type: 'mepRun',
  label: 'Tubulação / eletroduto',
  package: 'instalacoes',
  defaultProps: { system: 'eletrica', kind: 'eletroduto_20', start: [0, 0], end: [1, 0] },
  defaultName: (i) => `Trecho ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'mepRun',
    name: name ?? 'Trecho',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...mepRunModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? placeOn(),
  }),
  adjustProps: (el, patch) => {
    if (patch.system && patch.system !== el.props.system) {
      const k = MEP_SYSTEMS[sysOf(patch.system)].runs[0] as MepRunKind
      return { kind: k.id, height: k.height, endHeight: null, ...patch }
    }
    return patch
  },
  geometry: (el) => {
    const r = getMepRun(el)
    return { start: [r.start[0], r.height, r.start[1]], end: [r.end[0], r.endHeight, r.end[1]], height: r.kind.diameter, thickness: r.kind.diameter }
  },
  quantify: (el, ctx) => {
    const r = getMepRun(el)
    const vertical = Math.abs(r.endHeight - r.height) > 1e-3 ? `, subindo/descendo ${formatNumber(Math.abs(r.endHeight - r.height), 2)} m` : ''
    const line = because(
      lineFromCatalog(ctx.catalog, mepRunCode(r.system, r.kind.id), Math.round(r.length * 100) / 100, `inst_${r.system}`, el.id, el.type),
      `${el.name}: ${formatNumber(r.length, 2)} m — ${r.kind.label}${vertical}`,
    )
    return compactLines([line ? { ...line, primary: true } : null])
  },
  propertiesSchema: [
    { key: 'system', label: 'Sistema', type: 'select', options: systemOptions },
    {
      key: 'kind',
      label: 'Tipo',
      type: 'select',
      options: (el) => (MEP_SYSTEMS[getMepRun(el).system].runs as MepRunKind[]).map((k) => ({ value: k.id, label: k.label })),
    },
    { key: 'height', label: 'Altura do piso no início', type: 'number', unit: 'm', min: -5, max: 30, step: 0.05 },
    { key: 'endHeight', label: 'Altura do piso no fim (prumada: diferente do início)', type: 'number', unit: 'm', min: -5, max: 30, step: 0.05 },
  ],
  tools: MEP_SYSTEM_IDS.flatMap((s) =>
    (MEP_SYSTEMS[s].runs as MepRunKind[]).map((k): ToolDefinition => {
      const props = (start: Vec2, end: Vec2) => ({ system: s, kind: k.id, height: k.height, endHeight: k.height, start, end })
      return {
        id: mepRunToolId(s, k.id),
        label: k.label,
        icon: `mep-run-${s}`,
        elementType: 'mepRun',
        preview: (at, draft) => {
          const start = draft[draft.length - 1]
          return start ? mepRunModule.create({ props: props(start, at) }) : null
        },
        onPointerDown: (event) =>
          chainClick(event, (start, end) => {
            useEditorStore.getState().addElement(mepRunModule.create({ name: numbered(`Trecho ${MEP_SHORT_LABEL[s]}`), props: props(start, end) }))
          }),
      }
    }),
  ),
  Render: memo(RunMesh),
}
