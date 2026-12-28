import { finishLimits } from '@/geometry/wallBands'
import { BASE, isExisting } from '@/engine/existing'
import { memo, useMemo } from 'react'
import { FaceTags } from '@/modules/faceTags'
import * as THREE from 'three'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { distance2 } from '@/geometry/polygon'
import { formatNumber } from '@/utils/format'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Level, QuantityLineItem, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, ghostMaterial, materialKey, SelectionEdges } from '@/modules/shared'
import { lookField, showsColor, SurfaceMaterial } from '@/modules/appearance'
import {
  COLORED_FINISHES,
  COLUMN_FINISHES,
  DEFAULT_FINISH_COLOR,
  faceLayers,
  faceSlabs,
  FinishSlab,
  finishColor,
  finishServiceTotals,
  partColor,
  pieceParts,
  MIN_VISUAL_THICKNESS,
  normalizeFinishes,
  type ColumnFinish,
} from '@/modules/finishes'

export { COLUMN_FINISHES, FINISH_PRESETS, finishColor, DEFAULT_FINISH_COLOR, COLORED_FINISHES } from '@/modules/finishes'
export type { ColumnFinish } from '@/modules/finishes'

/**
 * Faces of a rectangular column, numbered as you read the plan: 1 up (−Z), 2 right (+X),
 * 3 down (+Z), 4 left (−X). Circular columns have a single face.
 */
export const COLUMN_FACES = [
  { id: '1', label: 'Face 1', axis: 'z', sign: -1 },
  { id: '2', label: 'Face 2', axis: 'x', sign: 1 },
  { id: '3', label: 'Face 3', axis: 'z', sign: 1 },
  { id: '4', label: 'Face 4', axis: 'x', sign: -1 },
] as const
import { nextIndex } from '@/modules/drawing'
import {
  activeLevelHeight,
  CODES,
  CONCRETE_COLOR,
  footingTopDepth,
  LINK_TOLERANCE,
  linkedFooting,
  steelRateField,
} from '@/modules/structure/common'

export interface ColumnProps {
  /** Base center (world X/Z) */
  position: Vec2
  section: 'retangular' | 'circular'
  width: number
  depth: number
  diameter: number
  /** Vertical height actually used (fixed, or resolved up to the next level) */
  height: number
  /** 'altura': fixed height · 'pavimento': up to the next level, plus topOffset */
  topMode: 'altura' | 'pavimento'
  /** Top relative to the next level's floor (m): +0.10 is 10 cm above, −0.10 below */
  topOffset: number
  rotation: string
  /** Inclination: horizontal offset of the top relative to the base (m) */
  topOffsetX: number
  topOffsetY: number
  finishes: ColumnFinish[]
  finishColor: string
  steelRate: number
  color: string
}

/**
 * Height of a column: fixed, or (like Revit's "top constraint") from its base up to the
 * next level's floor, shifted by topOffset.
 */
export function columnHeight(el: ElementRecord, levels: Level[] = useEditorStore.getState().levels): number {
  const p = el.props
  if (p.topMode !== 'pavimento') return Number(p.height ?? 3)
  const own = levels.find((l) => l.id === el.placement.levelId)
  if (!own) return Number(p.height ?? 3)
  const next = levels.filter((l) => l.elevation > own.elevation + 1e-6).sort((a, b) => a.elevation - b.elevation)[0]
  const top = (next ? next.elevation : own.elevation + own.height) + Number(p.topOffset ?? 0)
  const base = own.elevation + Number(el.placement.offset ?? 0)
  return Math.max(0.1, top - base)
}

export function getColumnProps(el: ElementRecord): ColumnProps {
  const p = el.props
  return {
    position: (p.position as Vec2) ?? [0, 0],
    section: p.section === 'circular' ? 'circular' : 'retangular',
    width: Number(p.width ?? 0.15),
    depth: Number(p.depth ?? 0.3),
    diameter: Number(p.diameter ?? 0.3),
    height: columnHeight(el),
    topMode: p.topMode === 'pavimento' ? 'pavimento' : 'altura',
    topOffset: Number(p.topOffset ?? 0),
    rotation: String(p.rotation ?? '0'),
    topOffsetX: Number(p.topOffsetX ?? 0),
    topOffsetY: Number(p.topOffsetY ?? 0),
    finishes: normalizeFinishes(p.finishes),
    finishColor: String(p.finishColor ?? DEFAULT_FINISH_COLOR),
    steelRate: Number(p.steelRate ?? 110),
    color: String(p.color ?? CONCRETE_COLOR),
  }
}

/**
 * Quantities of a column. The shaft above the level may be inclined (true length used);
 * when a footing is connected, a vertical arranque runs down to its top.
 */
export function columnMeasures(el: ElementRecord, elements: ElementRecord[] = []) {
  const c = getColumnProps(el)
  const footing = linkedFooting(el.id, elements)
  const arranque = footing && footing.placement.levelId === el.placement.levelId ? footingTopDepth(footing) : 0
  const circular = c.section === 'circular'
  const area = circular ? Math.PI * (c.diameter / 2) ** 2 : c.width * c.depth
  const perimeter = circular ? Math.PI * c.diameter : 2 * (c.width + c.depth)
  const offset = Math.hypot(c.topOffsetX, c.topOffsetY)
  const length = Math.hypot(c.height, offset)
  const inclination = (Math.atan2(offset, c.height) * 180) / Math.PI
  const totalLength = length + arranque
  const turned = c.rotation === '90'
  const sx = turned ? c.depth : c.width
  const sz = turned ? c.width : c.depth
  // The finished stretch, as shares of the height (the shaft may be inclined).
  const [y0, y1] = finishLimits(el.props.finishRange, 'all', c.height)
  const finished = { length: (length * (y1 - y0)) / c.height, center: length * ((y0 + y1) / 2 / c.height - 0.5) }
  const faces = circular
    ? [{ id: 'all', label: 'fuste', area: perimeter * finished.length, layers: c.finishes }]
    : COLUMN_FACES.map((f) => ({
        id: f.id as string,
        label: f.label.toLowerCase(),
        area: (f.axis === 'x' ? sz : sx) * finished.length,
        layers: faceLayers(el, f.id, c.finishes),
      }))
  const concrete = area * totalLength
  return {
    ...c,
    footing,
    arranque,
    circular,
    area,
    perimeter,
    length,
    inclination,
    totalLength,
    // kept for older callers: the column's full concrete length
    totalHeight: totalLength,
    concrete,
    form: perimeter * totalLength,
    steel: concrete * c.steelRate,
    // Finishes only on the exposed shaft (the arranque is buried), face by face
    faces,
    finished,
    finishArea: faces.reduce((sum, f) => sum + (f.layers.length ? f.area : 0), 0),
  }
}

function ColumnMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const elements = useEditorStore((s) => s.elements)
  // Columns that go up to the next level follow changes in the levels' heights.
  useEditorStore((s) => s.levels)
  const m = columnMeasures(element, elements)
  const [x, z] = m.position
  const turned = m.rotation === '90'

  // Inclined shaft: from the base point up to the offset top, oriented along that axis.
  const { center, quaternion } = useMemo(() => {
    const axis = new THREE.Vector3(m.topOffsetX, m.height, m.topOffsetY)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.clone().normalize())
    return {
      center: [x + m.topOffsetX / 2, baseY + m.height / 2, z + m.topOffsetY / 2] as [number, number, number],
      quaternion: q,
    }
  }, [x, z, baseY, m.height, m.topOffsetX, m.topOffsetY])

  const material = <SurfaceMaterial kind="concreto" element={element} color={m.color} roughness={0.85} ghost={ghost} />
  const shape = (len: number) =>
    m.circular ? (
      <cylinderGeometry args={[m.diameter / 2, m.diameter / 2, len, 28]} />
    ) : (
      <boxGeometry args={turned ? [m.depth, len, m.width] : [m.width, len, m.depth]} />
    )

  // Finish layers, face by face, inner to outer (a highlighted column shows its color).
  const highlight = showsColor(element, 'material') ? m.color : null
  const bare = m.finished.length < 1e-4
  const slabs = m.circular || bare
    ? []
    : COLUMN_FACES.flatMap((face) =>
        faceSlabs(
          faceLayers(element, face.id, m.finishes),
          face.axis,
          face.sign,
          (face.axis === 'x' ? (turned ? m.depth : m.width) : turned ? m.width : m.depth) / 2,
          face.axis === 'x' ? (turned ? m.width : m.depth) : turned ? m.depth : m.width,
          m.finished.length,
          m.finished.center,
        ).map((s, i, all) => ({ ...s, key: `${face.id}-${s.layer.id}`, outer: i === all.length - 1 })),
      )
  // Circular: shells all around.
  const ring = m.circular && !bare ? COLUMN_FINISHES.filter((f) => m.finishes.includes(f.id)) : []
  let grow = 0
  const rings = ring.map((layer) => {
    grow += Math.max(layer.thickness, MIN_VISUAL_THICKNESS)
    return { layer, r: m.diameter / 2 + grow }
  })
  const covered = slabs.length > 0 || rings.length > 0

  return (
    <group onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
      <group position={center} quaternion={quaternion}>
        <mesh>
          {shape(m.length)}
          {material}
          {selected && !covered && <SelectionEdges />}
        </mesh>
        {slabs.map((s) => (
          <FinishSlab
            key={s.key}
            layer={s.layer}
            color={partColor(element, s.layer.id, highlight ?? finishColor(s.layer, m.finishColor))}
            position={s.position}
            size={s.size}
            ghost={ghost}
            selected={selected && s.outer}
          />
        ))}
        {rings.map((s, i) => (
          <mesh key={s.layer.id} position={[0, m.finished.center, 0]}>
            <cylinderGeometry args={[s.r, s.r, m.finished.length, 36]} />
            <meshStandardMaterial
              key={materialKey(ghost)}
              color={partColor(element, s.layer.id, highlight ?? finishColor(s.layer, m.finishColor))}
              roughness={s.layer.id === 'porcelanato' || s.layer.id === 'ceramica' ? 0.25 : 0.8}
              {...ghostMaterial(ghost)}
            />
            {selected && i === rings.length - 1 && <SelectionEdges />}
          </mesh>
        ))}
        {selected && !ghost && !m.circular && (
          <FaceTags
            faces={COLUMN_FACES.map((f) => {
              const half = (f.axis === 'x' ? (turned ? m.depth : m.width) : turned ? m.width : m.depth) / 2 + 0.12
              return { label: f.id, position: f.axis === 'x' ? [f.sign * half, 0, 0] : [0, 0, f.sign * half] }
            })}
          />
        )}
      </group>
      {m.arranque > 0 && (
        <mesh position={[x, baseY - m.arranque / 2, z]}>
          {shape(m.arranque)}
          {material}
          {selected && <SelectionEdges />}
        </mesh>
      )}
    </group>
  )
}

const isRect = (el: ElementRecord) => el.props.section !== 'circular'
const isCircular = (el: ElementRecord) => el.props.section === 'circular'

export const columnModule: ElementModule = {
  type: 'column',
  label: 'Pilar',
  package: 'estrutural',
  defaultProps: {
    position: [0, 0],
    section: 'retangular',
    width: 0.15,
    depth: 0.3,
    diameter: 0.3,
    height: 3,
    // Old columns (no topMode saved) keep their fixed height; new ones get 'pavimento'.
    topMode: 'altura',
    topOffset: 0,
    rotation: '0',
    topOffsetX: 0,
    topOffsetY: 0,
    finishes: [],
    finishColor: DEFAULT_FINISH_COLOR,
    steelRate: 110,
    color: CONCRETE_COLOR,
  },
  defaultName: (i) => `P${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'column',
    name: name ?? 'Pilar',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...columnModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => {
    const c = getColumnProps(el)
    return { height: c.height, thickness: c.section === 'circular' ? c.diameter : c.width }
  },
  quantify: (el, ctx) => {
    const m = columnMeasures(el, ctx.elements)
    const f = (n: number) => formatNumber(n)
    const parts = [`${f(m.length)} m de pilar${m.inclination > 0.05 ? ` (inclinado ${f(m.inclination)}°)` : ''}`]
    if (m.arranque > 0) parts.push(`${f(m.arranque)} m de arranque até ${m.footing?.name ?? 'a sapata'}`)
    const why = parts.join(' + ')
    const line = (code: string, qty: number, reason: string) =>
      because(lineFromCatalog(ctx.catalog, code, qty, 'pilar', el.id, el.type), reason)
    const lines: (QuantityLineItem | null)[] = isExisting(el, BASE) ? [] : [
      { ...line(CODES.concrete, m.concrete, why)!, primary: true },
      line(
        m.circular ? CODES.formTube : CODES.formFrame,
        m.form,
        m.circular ? `forma tubular Ø${Math.round(m.diameter * 100)}cm · ${why}` : why,
      ),
      line(CODES.steel, m.steel, why),
    ]
    for (const svc of finishServiceTotals(m.faces.map((x) => ({ ...x, done: (l) => isExisting(el, l) })))) {
      lines.push(line(svc.code, svc.qty, `${svc.what}: ${f(svc.qty)} m² (${svc.parts.join(' + ')})`))
    }
    return compactLines(lines)
  },
  parts: (el) => pieceParts('Pilar (concreto, forma e aço)', columnMeasures(el, []).faces),
  propertiesSchema: [
    lookField,
    {
      key: 'section',
      label: 'Seção',
      type: 'select',
      options: [
        { value: 'retangular', label: 'Quadrada / retangular' },
        { value: 'circular', label: 'Circular' },
      ],
    },
    { key: 'width', label: 'Seção b', type: 'number', unit: 'm', min: 0.12, max: 1.5, step: 0.01, showIf: isRect },
    { key: 'depth', label: 'Seção h', type: 'number', unit: 'm', min: 0.12, max: 1.5, step: 0.01, showIf: isRect },
    { key: 'diameter', label: 'Diâmetro', type: 'number', unit: 'm', min: 0.15, max: 1.5, step: 0.05, showIf: isCircular },
    {
      key: 'topMode',
      label: 'Topo do pilar',
      type: 'select',
      options: [
        { value: 'pavimento', label: 'Até o próximo pavimento' },
        { value: 'altura', label: 'Altura fixa' },
      ],
    },
    {
      key: 'topOffset',
      label: 'Topo em relação ao pavimento de cima (+ acima / − abaixo)',
      type: 'number',
      unit: 'm',
      min: -5,
      max: 5,
      step: 0.01,
      showIf: (el) => el.props.topMode === 'pavimento',
    },
    {
      key: 'height',
      label: 'Altura (vertical)',
      type: 'number',
      unit: 'm',
      min: 0.1,
      max: 10,
      step: 0.05,
      showIf: (el) => el.props.topMode !== 'pavimento',
    },
    {
      key: 'rotation',
      label: 'Orientação',
      type: 'select',
      options: [
        { value: '0', label: 'h no eixo Y' },
        { value: '90', label: 'h no eixo X (girado 90°)' },
      ],
      showIf: isRect,
    },
    { key: 'topOffsetX', label: 'Inclinação: topo deslocado em X', type: 'number', unit: 'm', min: -5, max: 5, step: 0.05 },
    { key: 'topOffsetY', label: 'Inclinação: topo deslocado em Y', type: 'number', unit: 'm', min: -5, max: 5, step: 0.05 },
    steelRateField(110),
    { key: 'color', label: 'Cor do concreto', type: 'color' },
    {
      key: 'finishColor',
      label: 'Cor do acabamento (pintura, textura, porcelanato)',
      type: 'color',
      showIf: (el) => getColumnProps(el).finishes.some((f) => COLORED_FINISHES.includes(f)),
    },
  ],
  tools: [
    {
      id: 'column.place',
      label: 'Pilar',
      icon: 'column',
      elementType: 'column',
      preview: (at) =>
        columnModule.create({ props: { position: at, height: activeLevelHeight(), topMode: 'pavimento', topOffset: 0 } }),
      onPointerDown: (event) => {
        if (!acceptDrawClick(event.snapped, 150)) return
        const store = useEditorStore.getState()
        const id = store.addElement(
          columnModule.create({
            name: columnModule.defaultName(nextIndex('column')),
            // Full story height by default: from this level up to the next one.
            props: { position: event.snapped, height: activeLevelHeight(), topMode: 'pavimento', topOffset: 0 },
          }),
        )
        // Placed over a free footing: connect them (the footing centers under the column).
        const footing = store.elements.find(
          (e) =>
            e.type === 'footing' &&
            e.placement.levelId === store.activeLevelId &&
            !e.props.columnId &&
            distance2(e.props.position as Vec2, event.snapped) < LINK_TOLERANCE,
        )
        if (footing) {
          store.updateElementProps(footing.id, { columnId: id, position: [...event.snapped] })
          const name = useEditorStore.getState().elements.find((e) => e.id === id)?.name
          store.notify(`${name} conectado à ${footing.name}`)
        }
      },
    },
  ],
  Render: memo(ColumnMesh),
}
