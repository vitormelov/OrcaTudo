import { memo, useMemo } from 'react'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, QuantityLineItem, Vec2 } from '@/types'
import { useEditorStore, type FootingPreset } from '@/store/editorStore'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { acceptDrawClick } from '@/utils/drawGuard'
import { distance2 } from '@/geometry/polygon'
import { formatNumber } from '@/utils/format'
import { elementClick, SELECTION_COLOR, SelectionEdges } from '@/modules/shared'
import { lookField, SurfaceMaterial } from '@/modules/appearance'
import { nextIndex } from '@/modules/drawing'
import {
  CALICE_GAP,
  CODES,
  columnFootprint,
  CONCRETE_COLOR,
  LINK_TOLERANCE,
  linkedColumn,
  reinforcedConcreteLines,
  steelRateField,
} from '@/modules/structure/common'
import {
  footprintPolygon,
  frustumVolume,
  shapeStats,
  topScale,
  type FootingShape,
} from '@/modules/structure/footingGeometry'

/** What the toolbar's Sapata flyout offers */
export type { FootingPreset }
type FootingPresetType = FootingPreset['type']

export const FOOTING_PRESETS: { type: FootingPresetType; label: string; hint: string }[] = [
  { type: 'bloco', label: 'Bloco', hint: 'Bloco de concreto simples' },
  { type: 'calice', label: 'Bloco com cálice', hint: 'Encaixe para pilar pré-moldado' },
  { type: 'estacas', label: 'Bloco sobre estacas', hint: 'Estacas hélice contínua' },
  { type: 'sapata', label: 'Sapata', hint: 'Topo trapezoidal até o pilar' },
]

export interface FootingProps {
  position: Vec2
  /** 'bloco': prismatic · 'sapata': straight rodapé + frustum up to the pedestal */
  kind: 'bloco' | 'sapata'
  shape: FootingShape
  /** Triangle orientation, degrees */
  rotation: number
  /** Corner cut, m (0 = sharp corners) */
  chamfer: number
  width: number
  length: number
  height: number
  /** Sapata: height of the straight part at the bottom */
  baseHeight: number
  /** Sapata: pedestal size when no column is connected */
  topB: number
  topL: number
  depth: number
  steelRate: number
  color: string
  columnId: string
  calice: boolean
  caliceFit: 'pilar' | 'manual'
  caliceInnerB: number
  caliceInnerL: number
  caliceWall: number
  caliceHeight: number
}

export function getFootingProps(el: ElementRecord): FootingProps {
  const p = el.props
  const shape: FootingShape = p.shape === 'triangular' ? 'triangular' : 'retangular'
  const rotation = Number(p.rotation ?? 0)
  return {
    position: (p.position as Vec2) ?? [0, 0],
    kind: p.kind === 'sapata' ? 'sapata' : 'bloco',
    shape,
    rotation,
    chamfer: Number(p.chamfer ?? 0),
    width: Number(p.width ?? 0.8),
    length: Number(p.length ?? 0.8),
    height: Number(p.height ?? 0.4),
    baseHeight: Number(p.baseHeight ?? 0.2),
    topB: Number(p.topB ?? 0.35),
    topL: Number(p.topL ?? 0.45),
    depth: Number(p.depth ?? 1.5),
    steelRate: Number(p.steelRate ?? 60),
    color: String(p.color ?? CONCRETE_COLOR),
    columnId: String(p.columnId ?? ''),
    calice: p.calice === 'sim',
    caliceFit: p.caliceFit === 'manual' ? 'manual' : 'pilar',
    caliceInnerB: Number(p.caliceInnerB ?? 0.25),
    caliceInnerL: Number(p.caliceInnerL ?? 0.4),
    caliceWall: Number(p.caliceWall ?? 0.15),
    caliceHeight: Number(p.caliceHeight ?? 0.6),
  }
}

export function footingFootprint(el: ElementRecord): Vec2[] {
  const f = getFootingProps(el)
  return footprintPolygon(f.shape, f.width, f.length, f.chamfer, f.rotation)
}

/**
 * The cálice (socket for a precast column) as it is built: inner opening along X/Z.
 * With fit 'pilar' and a connected column, the opening follows the column + 5cm per side.
 */
export function caliceGeometry(el: ElementRecord, elements: ElementRecord[] = []) {
  const f = getFootingProps(el)
  if (!f.calice) return null
  const column = linkedColumn(el, elements)
  const fromColumn = f.caliceFit === 'pilar' && column
  const [colX, colZ] = column ? columnFootprint(column) : [0, 0]
  const innerB = fromColumn ? colX + 2 * CALICE_GAP : f.caliceInnerB
  const innerL = fromColumn ? colZ + 2 * CALICE_GAP : f.caliceInnerL
  const outerB = innerB + 2 * f.caliceWall
  const outerL = innerL + 2 * f.caliceWall
  const h = f.caliceHeight
  const concrete = (outerB * outerL - innerB * innerL) * h
  return {
    innerB,
    innerL,
    outerB,
    outerL,
    wall: f.caliceWall,
    height: h,
    fromColumn: Boolean(fromColumn),
    concrete,
    form: 2 * (innerB + innerL) * h + 2 * (outerB + outerL) * h,
    steel: concrete * f.steelRate,
    outerVolume: outerB * outerL * h,
  }
}

/** Sapata top: pedestal sized from the connected column (+5cm per side) or from topB × topL. */
function sapataTop(el: ElementRecord, elements: ElementRecord[], poly: Vec2[]) {
  const f = getFootingProps(el)
  const column = linkedColumn(el, elements)
  const [tx, tz] = column
    ? columnFootprint(column).map((v) => v + 2 * CALICE_GAP)
    : [f.topB, f.topL]
  const h0 = Math.min(f.baseHeight, f.height)
  return { ...topScale(f.shape, poly, f.width, f.length, tx, tz), h0, h1: f.height - h0, tx, tz, fromColumn: Boolean(column) }
}

/** Quantities that define a footing, shared by the budget, the rules and the properties panel. */
export function footingMeasures(el: ElementRecord, elements: ElementRecord[] = []) {
  const f = getFootingProps(el)
  const poly = footprintPolygon(f.shape, f.width, f.length, f.chamfer, f.rotation)
  const st = shapeStats(poly)
  const top = f.kind === 'sapata' ? sapataTop(el, elements, poly) : null
  const concrete = top
    ? st.area * top.h0 + frustumVolume(st.area, top.kx, top.kz, top.h1)
    : st.area * f.height
  // Sapata: the sloped faces are concreted without forms, only the straight rodapé gets them.
  const form = st.perimeter * (top ? top.h0 : f.height)
  const excavation = (st.sizeX + 0.4) * (st.sizeZ + 0.4) * f.depth
  const leanArea = (st.sizeX + 0.1) * (st.sizeZ + 0.1)
  const calice = caliceGeometry(el, elements)
  return {
    ...f,
    poly,
    area: st.area,
    perimeter: st.perimeter,
    sizeX: st.sizeX,
    sizeZ: st.sizeZ,
    top,
    concrete,
    form,
    steel: concrete * f.steelRate,
    excavation,
    leanArea,
    calice,
    backfill: Math.max(0, excavation - concrete - leanArea * 0.05 - (calice?.outerVolume ?? 0)),
  }
}

/** Props a new foundation starts with, per toolbar preset. */
export function presetProps(preset: FootingPreset): Record<string, unknown> {
  const tri = preset.shape === 'triangular'
  const base: Record<string, unknown> = {
    shape: preset.shape,
    rotation: 0,
    chamfer: tri ? 0.15 : 0,
    width: tri ? 1.4 : 0.8,
    length: tri ? 1.21 : 0.8,
    kind: 'bloco',
    calice: 'nao',
  }
  if (preset.type === 'calice') return { ...base, calice: 'sim', height: 0.5 }
  if (preset.type === 'sapata') {
    return { ...base, kind: 'sapata', width: tri ? 1.8 : 1.2, length: tri ? 1.56 : 1.2, height: 0.5, baseHeight: 0.2 }
  }
  // Piles are separate elements, added inside the block right after it is placed.
  // Sized for 4 Ø40 piles (or 3 in a triangle) at the standard spacing.
  if (preset.type === 'estacas') {
    return { ...base, height: 0.6, depth: 1.0, ...(tri ? { width: 2.45, length: 2.12 } : { width: 1.9, length: 1.9 }) }
  }
  return base
}

const PRESET_NAME: Record<FootingPresetType, string> = {
  bloco: 'Bloco',
  calice: 'Bloco c/ cálice',
  estacas: 'Bloco s/ estacas',
  sapata: 'Sapata',
}

/** Connects a footing to a column (centering it under the column) or disconnects it. */
export function connectFooting(footing: ElementRecord, columnId: string | null) {
  const store = useEditorStore.getState()
  const column = columnId ? store.elements.find((e) => e.id === columnId) : undefined
  store.updateElementProps(
    footing.id,
    column ? { columnId: column.id, position: [...(column.props.position as Vec2)] } : { columnId: '' },
  )
}

/** Columns on the footing's level, nearest first — candidates for the connection. */
export function columnCandidates(footing: ElementRecord, elements: ElementRecord[]) {
  const pos = getFootingProps(footing).position
  return elements
    .filter((e) => e.type === 'column' && e.placement.levelId === footing.placement.levelId)
    .map((c) => ({ column: c, distance: distance2(c.props.position as Vec2, pos) }))
    .sort((a, b) => a.distance - b.distance)
}

/** Solid between two polygons with the same vertex count (prism when they are equal). */
function loftGeometry(bottom: Vec2[], top: Vec2[], y0: number, y1: number) {
  const pos: number[] = []
  const n = bottom.length
  const B = bottom.map(([x, z]) => [x, y0, z])
  const T = top.map(([x, z]) => [x, y1, z])
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    tri(B[i], B[j], T[j])
    tri(B[i], T[j], T[i])
  }
  // Footprints are convex, so a fan closes the caps.
  for (let i = 1; i < n - 1; i++) {
    tri(B[0], B[i + 1], B[i])
    tri(T[0], T[i], T[i + 1])
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  return geo
}

const noRaycast = () => null

function FootingMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const elements = useEditorStore((s) => s.elements)
  const m = footingMeasures(element, elements)
  const [x, z] = m.position
  const bottom = baseY - m.depth
  const top = bottom + m.height
  const groundY = baseY + 0.012

  const solids = useMemo(() => {
    if (!m.top) return [loftGeometry(m.poly, m.poly, bottom, top)]
    const yMid = bottom + m.top.h0
    const scaled = m.poly.map(([px, pz]) => [px * m.top!.kx, pz * m.top!.kz] as Vec2)
    return [loftGeometry(m.poly, m.poly, bottom, yMid), loftGeometry(m.poly, scaled, yMid, top)]
    // The geometry only depends on these numbers (poly compared by value).
  }, [JSON.stringify(m.poly), bottom, top, m.top?.h0, m.top?.kx, m.top?.kz])

  const material = <SurfaceMaterial kind="concreto" element={element} color={m.color} ghost={ghost} side={THREE.DoubleSide} />

  // Cálice walls on top: two along X (full outer width) and two along Z between them.
  const c = m.calice
  const walls: { pos: [number, number, number]; size: [number, number, number] }[] = []
  if (c) {
    const cy = top + c.height / 2
    const zOff = (c.innerL + c.wall) / 2
    const xOff = (c.innerB + c.wall) / 2
    walls.push(
      { pos: [x, cy, z - zOff], size: [c.outerB, c.height, c.wall] },
      { pos: [x, cy, z + zOff], size: [c.outerB, c.height, c.wall] },
      { pos: [x - xOff, cy, z], size: [c.wall, c.height, c.innerL] },
      { pos: [x + xOff, cy, z], size: [c.wall, c.height, c.innerL] },
    )
  }

  const outline = [...m.poly, m.poly[0]].map(([px, pz]) => [x + px, groundY, z + pz] as [number, number, number])
  return (
    <group>
      <group onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
        <group position={[x, 0, z]}>
          {solids.map((g, i) => (
            <mesh key={i} geometry={g}>
              {material}
              {selected && <SelectionEdges />}
            </mesh>
          ))}
        </group>
        {walls.map((w, i) => (
          <mesh key={`c${i}`} position={w.pos}>
            <boxGeometry args={w.size} />
            {material}
            {selected && <SelectionEdges />}
          </mesh>
        ))}
      </group>
      {/* Buried: mark the footprint on the ground so you know where to click. */}
      {!ghost && (
        <>
          <Line
            points={outline}
            color={selected ? SELECTION_COLOR : '#64748b'}
            lineWidth={selected ? 2.5 : 1.5}
            dashed={!selected}
            dashSize={0.12}
            gapSize={0.08}
            raycast={noRaycast}
          />
        </>
      )}
    </group>
  )
}

const isSapata = (el: ElementRecord) => el.props.kind === 'sapata'
const isTriangle = (el: ElementRecord) => el.props.shape === 'triangular'
const caliceOn = (el: ElementRecord) => el.props.calice === 'sim'
const caliceManual = (el: ElementRecord) => caliceOn(el) && el.props.caliceFit === 'manual'

export const footingModule: ElementModule = {
  type: 'footing',
  label: 'Fundação',
  package: 'estrutural',
  defaultProps: {
    position: [0, 0],
    kind: 'bloco',
    shape: 'retangular',
    rotation: '0',
    chamfer: 0,
    width: 0.8,
    length: 0.8,
    height: 0.4,
    baseHeight: 0.2,
    topB: 0.35,
    topL: 0.45,
    depth: 1.5,
    steelRate: 60,
    color: CONCRETE_COLOR,
    columnId: '',
    calice: 'nao',
    caliceFit: 'pilar',
    caliceInnerB: 0.25,
    caliceInnerL: 0.4,
    caliceWall: 0.15,
    caliceHeight: 0.6,
  },
  defaultName: (i) => `Sapata ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'footing',
    name: name ?? 'Sapata',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...footingModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => {
    const f = getFootingProps(el)
    return { height: f.height, thickness: f.width }
  },
  quantify: (el, ctx) => {
    // Excavation, lean concrete, backfill and bota-fora are deduced by the foundation rules.
    const m = footingMeasures(el, ctx.elements)
    const f = (n: number) => formatNumber(n)
    const shapeWhy =
      (m.shape === 'triangular' ? `bloco triangular ${f(m.width)} × ${f(m.length)} m` : '') +
      (m.chamfer > 0 ? `${m.shape === 'triangular' ? ', ' : ''}cantos chanfrados ${f(m.chamfer)} m` : '')
    const mainWhy = m.top
      ? `rodapé de ${f(m.top.h0)} m + tronco até o pedestal ${f(m.top.tx)} × ${f(m.top.tz)} m${m.top.fromColumn ? ' (pilar + 5cm)' : ''}; faces inclinadas sem forma`
      : shapeWhy
    const lines: (QuantityLineItem | null)[] = reinforcedConcreteLines(
      ctx,
      el,
      'fundação',
      m.concrete,
      { code: CODES.formFoundation, area: m.form },
      m.steelRate,
    ).map((l) => (mainWhy ? because(l, mainWhy) : l))
    const line = (code: string, qty: number, why: string) =>
      because(lineFromCatalog(ctx.catalog, code, qty, 'fundação', el.id, el.type), why)
    const c = m.calice
    if (c) {
      const why = `cálice: abertura ${f(c.innerB)} × ${f(c.innerL)} m${c.fromColumn ? ' (pilar + 5cm de folga)' : ''}, paredes de ${f(c.wall)} m, altura ${f(c.height)} m`
      lines.push(line(CODES.concrete, c.concrete, why), line(CODES.formFoundation, c.form, why), line(CODES.steel, c.steel, why))
    }
    return compactLines(lines)
  },
  propertiesSchema: [
    lookField,
    {
      key: 'kind',
      label: 'Tipo',
      type: 'select',
      options: [
        { value: 'bloco', label: 'Bloco (prismático)' },
        { value: 'sapata', label: 'Sapata (topo trapezoidal)' },
      ],
    },
    {
      key: 'shape',
      label: 'Formato',
      type: 'select',
      options: [
        { value: 'retangular', label: 'Retangular / quadrado' },
        { value: 'triangular', label: 'Triangular' },
      ],
    },
    {
      key: 'rotation',
      label: 'Orientação do triângulo',
      type: 'select',
      options: [
        { value: '0', label: 'Ponta para −Y (0°)' },
        { value: '90', label: 'Ponta para +X (90°)' },
        { value: '180', label: 'Ponta para +Y (180°)' },
        { value: '270', label: 'Ponta para −X (270°)' },
      ],
      showIf: isTriangle,
    },
    { key: 'width', label: 'Largura B / base do triângulo (eixo X)', type: 'number', unit: 'm', min: 0.4, max: 8, step: 0.05 },
    { key: 'length', label: 'Comprimento L / altura do triângulo (eixo Y)', type: 'number', unit: 'm', min: 0.4, max: 8, step: 0.05 },
    { key: 'chamfer', label: 'Chanfro nos cantos (0 = sem)', type: 'number', unit: 'm', min: 0, max: 1, step: 0.05 },
    { key: 'height', label: 'Altura total h', type: 'number', unit: 'm', min: 0.2, max: 2.5, step: 0.05 },
    { key: 'baseHeight', label: 'Altura do rodapé (parte reta)', type: 'number', unit: 'm', min: 0.1, max: 1.5, step: 0.05, showIf: isSapata },
    {
      key: 'topB',
      label: 'Pedestal no topo (eixo X)',
      type: 'number',
      unit: 'm',
      min: 0.2,
      max: 2,
      step: 0.05,
      showIf: (el, els) => isSapata(el) && !linkedColumn(el, els ?? []),
    },
    {
      key: 'topL',
      label: 'Pedestal no topo (eixo Y)',
      type: 'number',
      unit: 'm',
      min: 0.2,
      max: 2,
      step: 0.05,
      showIf: (el, els) => isSapata(el) && !linkedColumn(el, els ?? []),
    },
    { key: 'depth', label: 'Profundidade do fundo', type: 'number', unit: 'm', min: 0.5, max: 5, step: 0.1 },
    {
      key: 'calice',
      label: 'Cálice (para pilar pré-moldado)',
      type: 'select',
      options: [
        { value: 'nao', label: 'Sem cálice' },
        { value: 'sim', label: 'Com cálice' },
      ],
    },
    {
      key: 'caliceFit',
      label: 'Abertura do cálice',
      type: 'select',
      options: [
        { value: 'pilar', label: 'Pelo pilar conectado (+5cm de folga)' },
        { value: 'manual', label: 'Digitar medidas' },
      ],
      showIf: caliceOn,
    },
    { key: 'caliceInnerB', label: 'Abertura interna (eixo X)', type: 'number', unit: 'm', min: 0.15, max: 1.5, step: 0.01, showIf: caliceManual },
    { key: 'caliceInnerL', label: 'Abertura interna (eixo Y)', type: 'number', unit: 'm', min: 0.15, max: 1.5, step: 0.01, showIf: caliceManual },
    { key: 'caliceWall', label: 'Espessura das paredes do cálice', type: 'number', unit: 'm', min: 0.08, max: 0.4, step: 0.01, showIf: caliceOn },
    { key: 'caliceHeight', label: 'Altura do cálice', type: 'number', unit: 'm', min: 0.2, max: 1.5, step: 0.05, showIf: caliceOn },
    steelRateField(60),
    { key: 'color', label: 'Cor', type: 'color' },
  ],
  tools: [
    {
      id: 'footing.place',
      label: 'Sapata',
      icon: 'footing',
      elementType: 'footing',
      preview: (at) => footingModule.create({ props: { ...presetProps(useEditorStore.getState().footingPreset), position: at } }),
      onPointerDown: (event) => {
        if (!acceptDrawClick(event.snapped, 150)) return
        const store = useEditorStore.getState()
        const preset = store.footingPreset
        // Placed under a column: connect to it right away.
        const column = store.elements.find(
          (e) =>
            e.type === 'column' &&
            e.placement.levelId === store.activeLevelId &&
            distance2(e.props.position as Vec2, event.snapped) < LINK_TOLERANCE &&
            !store.elements.some((f) => f.type === 'footing' && f.props.columnId === e.id),
        )
        store.addElement(
          footingModule.create({
            name: `${PRESET_NAME[preset.type]} ${nextIndex('footing')}`,
            props: {
              ...presetProps(preset),
              ...(column
                ? { position: [...(column.props.position as Vec2)], columnId: column.id }
                : { position: event.snapped }),
            },
          }),
        )
        if (column) store.notify(`Fundação conectada ao ${column.name}`)
        else if (preset.type === 'estacas') {
          // Next step for a pile cap: click the pile positions inside it.
          store.setActiveTool('pile.place')
          store.notify('Agora clique dentro do bloco para colocar as estacas · Esc termina')
        }
      },
    },
  ],
  Render: memo(FootingMesh),
}
