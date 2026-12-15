import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { Line } from '@react-three/drei'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Level, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { polygonArea, polygonPerimeter, rectangleFromCorners } from '@/geometry/polygon'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, ghostMaterial, materialKey, SELECTION_COLOR } from '@/modules/shared'
import { formatNumber } from '@/utils/format'
import { nextIndex, polygonClick } from '@/modules/drawing'
import { stickyProps } from '@/modules/sticky'
import { SiteLabel } from '@/modules/site/SiteLabel'

/*
 * Escavação (movimento de terra): an area dug to a depth, with sloped sides (talude).
 * Budget: the dug volume, the bota-fora (volume × empolamento) and the compaction of the bottom.
 */

const CODES = {
  mecanizada: '03.001.030',
  manual: '03.001.002',
  botaFora: '03.001.020',
  compactacao: '03.003.001',
}

export interface ExcavationProps {
  /** Outline of the bottom of the cut */
  vertices: Vec2[]
  depth: number
  /** Talude: horizontal metres per vertical metre (0 = vertical sides) */
  slope: number
  method: 'mecanizada' | 'manual'
  /** Swell of the loose soil, % */
  swell: number
  destination: 'bota_fora' | 'obra'
  compact: 'sim' | 'nao'
  color: string
}

export type BottomMode = 'profundidade' | 'nivel' | 'cota'

/**
 * Top and bottom of the cut, as elevations: the top is the element's level + offset; the
 * bottom is that minus the profundidade, or another level + offset, or an absolute cota.
 */
export function excavationLevels(el: ElementRecord, levels = useEditorStore.getState().levels) {
  const p = el.props
  const lvl = levels.find((l) => l.id === el.placement.levelId) ?? levels.find((l) => l.index === 0)
  const top = (lvl?.elevation ?? 0) + (el.placement.offset ?? 0)
  const mode: BottomMode = p.bottomMode === 'nivel' || p.bottomMode === 'cota' ? p.bottomMode : 'profundidade'
  let bottom = top - Math.max(0.05, Number(p.depth ?? 1))
  if (mode === 'nivel') {
    const b = levels.find((l) => l.id === p.bottomLevelId) ?? lvl
    bottom = (b?.elevation ?? 0) + Number(p.bottomOffset ?? 0)
  } else if (mode === 'cota') bottom = Number(p.bottomElevation ?? top - 1)
  return { mode, top, bottom, depth: Math.max(0.05, top - bottom) }
}

export function getExcavationProps(el: ElementRecord, levels?: Level[]): ExcavationProps {
  const p = el.props
  return {
    vertices: (p.vertices as Vec2[]) ?? [],
    depth: excavationLevels(el, levels).depth,
    slope: Math.max(0, Number(p.slope ?? 0)),
    method: p.method === 'manual' ? 'manual' : 'mecanizada',
    swell: Math.max(0, Number(p.swell ?? 30)),
    destination: p.destination === 'obra' ? 'obra' : 'bota_fora',
    compact: p.compact === 'nao' ? 'nao' : 'sim',
    color: String(p.color ?? '#8b6b4a'),
  }
}

/** Outline pushed outwards by `d` (mitred corners); works for either winding. */
export function offsetPolygon(vertices: Vec2[], d: number): Vec2[] {
  if (d <= 0 || vertices.length < 3) return vertices
  // Signed area > 0 = counter-clockwise in (x, z)
  let s = 0
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i]
    const b = vertices[(i + 1) % vertices.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  const out = s > 0 ? 1 : -1
  const n = vertices.length
  return vertices.map((v, i) => {
    const prev = vertices[(i - 1 + n) % n]
    const next = vertices[(i + 1) % n]
    const e1 = norm([v[0] - prev[0], v[1] - prev[1]])
    const e2 = norm([next[0] - v[0], next[1] - v[1]])
    // Outward normals of the two edges
    const n1: Vec2 = [out * e1[1], -out * e1[0]]
    const n2: Vec2 = [out * e2[1], -out * e2[0]]
    const bis = norm([n1[0] + n2[0], n1[1] + n2[1]])
    const cos = bis[0] * n1[0] + bis[1] * n1[1]
    const k = d / Math.max(cos, 0.2)
    return [v[0] + bis[0] * k, v[1] + bis[1] * k]
  })
}

function norm(v: Vec2): Vec2 {
  const l = Math.hypot(v[0], v[1]) || 1
  return [v[0] / l, v[1] / l]
}

export function excavationMeasures(el: ElementRecord, levels?: Level[]) {
  const e = getExcavationProps(el, levels)
  const bottomArea = polygonArea(e.vertices)
  const perimeter = polygonPerimeter(e.vertices)
  const run = e.slope * e.depth
  // Prism + sloped strips + corner cones (exact for a convex outline).
  const volume = bottomArea * e.depth + (perimeter * run * e.depth) / 2 + (Math.PI * run * run * e.depth) / 3
  const top = offsetPolygon(e.vertices, run)
  return {
    ...e,
    bottomArea,
    topArea: polygonArea(top),
    top,
    perimeter,
    volume,
    looseVolume: volume * (1 + e.swell / 100),
  }
}

const noRaycast = () => null

/** Pit: bottom face plus the (sloped) sides, open at the top. */
function pitGeometry(bottom: Vec2[], top: Vec2[], depth: number) {
  const pos: number[] = []
  const push = (p: Vec2, y: number) => pos.push(p[0], y, p[1])
  const n = bottom.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    push(bottom[i], -depth)
    push(bottom[j], -depth)
    push(top[j], 0)
    push(bottom[i], -depth)
    push(top[j], 0)
    push(top[i], 0)
  }
  const tris = THREE.ShapeUtils.triangulateShape(
    bottom.map((v) => new THREE.Vector2(v[0], v[1])),
    [],
  )
  for (const t of tris) for (const k of t) push(bottom[k], -depth)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

function ExcavationMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const plan = useEditorStore((s) => s.viewMode === 'planta')
  // a level moving (height, elevation) moves a bottom given by level or cota
  const levels = useEditorStore((s) => s.levels)
  const m = excavationMeasures(element, levels)
  const geometry = useMemo(
    () => (m.vertices.length >= 3 ? pitGeometry(m.vertices, m.top, m.depth) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(m.vertices), JSON.stringify(m.top), m.depth],
  )
  if (!geometry) return null
  const y = baseY + 0.006
  const outline = (pts: Vec2[], yy: number) =>
    [...pts, pts[0]].map((v) => [v[0], yy, v[1]] as [number, number, number])
  const cx = m.vertices.reduce((a, v) => a + v[0], 0) / m.vertices.length
  const cz = m.vertices.reduce((a, v) => a + v[1], 0) / m.vertices.length

  return (
    <group onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
      <mesh geometry={geometry} position={[0, baseY, 0]}>
        <meshStandardMaterial
          key={materialKey(ghost)}
          color={m.color}
          roughness={1}
          side={THREE.DoubleSide}
          {...ghostMaterial(ghost)}
        />
      </mesh>
      {/* Top edge of the cut, and the bottom (dashed) when there is a talude */}
      <Line
        points={outline(m.top, y)}
        color={selected ? SELECTION_COLOR : '#6b4f35'}
        lineWidth={selected ? 3 : 2}
        raycast={noRaycast}
      />
      {m.slope > 0 && (
        <Line
          points={outline(m.vertices, plan ? y : baseY - m.depth + 0.01)}
          color={selected ? SELECTION_COLOR : '#6b4f35'}
          lineWidth={1}
          dashed
          dashSize={0.3}
          gapSize={0.2}
          raycast={noRaycast}
        />
      )}
      {!ghost && (
        <SiteLabel id={element.id} position={[cx, y + 0.05, cz]}>
          <div className="whitespace-nowrap rounded bg-[#6b4f35]/85 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white">
            Escavação {formatNumber(m.depth)} m · {formatNumber(m.volume, 1)} m³
          </div>
        </SiteLabel>
      )}
    </group>
  )
}

function createExcavation(vertices: Vec2[]) {
  const store = useEditorStore.getState()
  store.addElement(
    excavationModule.create({
      name: excavationModule.defaultName(nextIndex('excavation')),
      props: { ...stickyProps('excavation'), vertices },
      placement: { levelId: store.levels.find((l) => l.index === 0)?.id ?? '', offset: 0 },
    }),
  )
}

export const excavationModule: ElementModule = {
  type: 'excavation',
  label: 'Escavação',
  package: 'terraplenagem',
  defaultProps: {
    vertices: [],
    depth: 1,
    slope: 0,
    method: 'mecanizada',
    swell: 30,
    destination: 'bota_fora',
    compact: 'sim',
    color: '#8b6b4a',
  },
  stickyProps: ['depth', 'slope', 'method', 'swell', 'destination', 'compact'],
  defaultName: (i) => `Escavação ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'excavation',
    name: name ?? 'Escavação',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...excavationModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => ({ vertices: getExcavationProps(el).vertices }),
  quantify: (el, ctx) => {
    const m = excavationMeasures(el, ctx.levels)
    const f = (n: number, d = 2) => n.toFixed(d).replace('.', ',')
    const line = (code: string, qty: number, reason: string) =>
      because(lineFromCatalog(ctx.catalog, code, qty, 'movimento_terra', el.id, el.type), reason)
    const shape =
      m.slope > 0
        ? `fundo ${f(m.bottomArea)} m², topo ${f(m.topArea)} m² (talude ${f(m.slope)}:1) × ${f(m.depth)} m`
        : `${f(m.bottomArea)} m² × ${f(m.depth)} m`
    return compactLines([
      { ...line(CODES[m.method], m.volume, `${f(m.volume)} m³ = ${shape}`)!, primary: true },
      m.destination === 'bota_fora'
        ? line(CODES.botaFora, m.looseVolume, `${f(m.volume)} m³ × ${f(1 + m.swell / 100)} (empolamento ${f(m.swell, 0)}%)`)
        : null,
      m.compact === 'sim' ? line(CODES.compactacao, m.bottomArea, `fundo da escavação: ${f(m.bottomArea)} m²`) : null,
    ])
  },
  adjustProps: (el, patch) => {
    // Switching how the bottom is given keeps the same bottom: fill in the new fields from it.
    const mode = patch.bottomMode as BottomMode | undefined
    if (!mode || mode === excavationLevels(el).mode) return patch
    const levels = useEditorStore.getState().levels
    const { top, bottom } = excavationLevels(el)
    const r = (n: number) => Math.round(n * 100) / 100
    if (mode === 'profundidade') return { depth: r(Math.max(0.05, top - bottom)), ...patch }
    if (mode === 'cota') return { bottomElevation: r(bottom), ...patch }
    // the level just at or below the bottom
    const under = [...levels].sort((a, b) => b.elevation - a.elevation).find((l) => l.elevation <= bottom + 1e-6) ?? levels.find((l) => l.id === el.placement.levelId)
    return { bottomLevelId: under?.id, bottomOffset: r(bottom - (under?.elevation ?? 0)), ...patch }
  },
  propertiesSchema: [
    {
      key: 'bottomMode',
      label: 'Fundo da escavação',
      type: 'select',
      options: [
        { value: 'profundidade', label: 'Profundidade a partir do topo' },
        { value: 'nivel', label: 'Até um pavimento (+ offset)' },
        { value: 'cota', label: 'Cota absoluta' },
      ],
    },
    {
      key: 'depth',
      label: 'Profundidade',
      type: 'number',
      unit: 'm',
      min: 0.1,
      max: 30,
      step: 0.1,
      showIf: (el) => excavationLevels(el).mode === 'profundidade',
    },
    {
      key: 'bottomLevelId',
      label: 'Pavimento do fundo',
      type: 'select',
      options: () =>
        [...useEditorStore.getState().levels]
          .sort((a, b) => b.index - a.index)
          .map((l) => ({ value: l.id, label: `${l.name} (${l.elevation >= 0 ? '+' : ''}${formatNumber(l.elevation)} m)` })),
      showIf: (el) => excavationLevels(el).mode === 'nivel',
    },
    {
      key: 'bottomOffset',
      label: 'Offset do fundo em relação ao pavimento',
      type: 'number',
      unit: 'm',
      min: -10,
      max: 10,
      step: 0.05,
      showIf: (el) => excavationLevels(el).mode === 'nivel',
    },
    {
      key: 'bottomElevation',
      label: 'Cota do fundo',
      type: 'number',
      unit: 'm',
      min: -50,
      max: 50,
      step: 0.05,
      showIf: (el) => excavationLevels(el).mode === 'cota',
    },
    {
      key: 'slope',
      label: 'Talude (horizontal por 1 m de altura; 0 = vertical)',
      type: 'number',
      unit: 'm',
      min: 0,
      max: 3,
      step: 0.1,
    },
    {
      key: 'method',
      label: 'Escavação',
      type: 'select',
      options: [
        { value: 'mecanizada', label: 'Mecanizada (retroescavadeira)' },
        { value: 'manual', label: 'Manual' },
      ],
    },
    {
      key: 'destination',
      label: 'Terra escavada',
      type: 'select',
      options: [
        { value: 'bota_fora', label: 'Bota-fora (carga, transporte e descarte)' },
        { value: 'obra', label: 'Fica na obra (sem transporte)' },
      ],
    },
    {
      key: 'swell',
      label: 'Empolamento',
      type: 'number',
      unit: '%',
      min: 0,
      max: 60,
      step: 5,
      showIf: (el) => getExcavationProps(el).destination === 'bota_fora',
    },
    {
      key: 'compact',
      label: 'Compactar o fundo',
      type: 'select',
      options: [
        { value: 'sim', label: 'Sim (compactador tipo sapo)' },
        { value: 'nao', label: 'Não' },
      ],
    },
    { key: 'color', label: 'Cor', type: 'color' },
  ],
  tools: [
    {
      id: 'excavation.rect',
      label: 'Escavação',
      icon: 'excavation',
      elementType: 'excavation',
      onPointerDown: (event) => {
        if (!acceptDrawClick(event.snapped, 150)) return
        const store = useEditorStore.getState()
        const first = store.draftVertices[0]
        if (!first) {
          store.setDraftVertices([event.snapped])
          return
        }
        store.setDraftVertices([])
        const corners = rectangleFromCorners(first, event.snapped)
        if (polygonArea(corners) < 0.25) {
          store.notify('Escavação pequena demais')
          return
        }
        createExcavation(corners)
      },
    },
    {
      id: 'excavation.draw',
      label: 'Escavação irregular',
      icon: 'excavation-poly',
      elementType: 'excavation',
      onPointerDown: (event) => polygonClick(event, 'da escavação', createExcavation),
    },
  ],
  Render: memo(ExcavationMesh),
}
