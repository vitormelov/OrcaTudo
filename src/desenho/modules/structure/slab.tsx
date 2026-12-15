import { memo } from 'react'
import { stickyProps } from '@/modules/sticky'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog, primaryLine } from '@/engine/quantify'
import { formatNumber } from '@/utils/format'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { isSelfIntersecting, polygonArea, polygonPerimeter } from '@/geometry/polygon'
import { createHorizontalShape } from '@/geometry/shape'
import { defaultPlacement } from '@/utils/levels'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { elementClick, SelectionEdges } from '@/modules/shared'
import { lookField, SurfaceMaterial } from '@/modules/appearance'
import { nextIndex, polygonClick } from '@/modules/drawing'
import {
  CODES,
  CONCRETE_COLOR,
  reinforcedConcreteLines,
  steelRateField,
  useLevelTop,
} from '@/modules/structure/common'

/** Concrete topping over a precast (treliçada) slab, m³/m² */
const TOPPING = 0.04
/** Distribution mesh + negative reinforcement for precast slabs, kg/m² */
const PRECAST_STEEL = 1.2

/** 'teto': top at the story height (under the level above) · 'piso': top at the level's base */
export type SlabMode = 'teto' | 'piso'

export interface SlabProps {
  vertices: Vec2[]
  mode: SlabMode
  kind: string
  thickness: number
  steelRate: number
  color: string
}

export function getSlabProps(el: ElementRecord): SlabProps {
  const p = el.props
  return {
    vertices: (p.vertices as Vec2[]) ?? [],
    mode: p.mode === 'piso' ? 'piso' : 'teto',
    kind: String(p.kind ?? 'macica'),
    thickness: Number(p.thickness ?? 0.1),
    steelRate: Number(p.steelRate ?? 80),
    color: String(p.color ?? CONCRETE_COLOR),
  }
}

/** Capa (top layer) of a ribbed slab, m */
const RIBBED_TOPPING = 0.05
/**
 * Share of the volume below the capa that is concrete ribs: 61×61cm cubetas on a 70cm grid
 * leave 1 − 0.61²/0.70² ≈ 24% for the ribs.
 */
const RIB_FRACTION = 0.24

/** Typical total height when switching slab type, m */
const DEFAULT_THICKNESS: Record<string, number> = { macica: 0.1, trelicada: 0.12, nervurada: 0.25 }

export function slabMeasures(el: ElementRecord) {
  const s = getSlabProps(el)
  const area = polygonArea(s.vertices)
  const perimeter = polygonPerimeter(s.vertices)
  const precast = s.kind === 'trelicada'
  const ribbed = s.kind === 'nervurada'
  // Concrete per m² ("espessura média equivalente")
  const concretePerM2 = precast
    ? TOPPING
    : ribbed
      ? RIBBED_TOPPING + RIB_FRACTION * Math.max(0, s.thickness - RIBBED_TOPPING)
      : s.thickness
  const concrete = area * concretePerM2
  return {
    ...s,
    area,
    perimeter,
    precast,
    ribbed,
    concretePerM2,
    concrete,
    steel: precast ? area * PRECAST_STEEL : concrete * s.steelRate,
  }
}

function SlabMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const levelTop = useLevelTop(element)
  const baseY = useElementBaseY(element)
  const { vertices, thickness, color, mode } = getSlabProps(element)
  if (vertices.length < 3) return null
  // Piso: the slab's top is the level itself (finishes go on top of it).
  const top = mode === 'piso' ? baseY : levelTop
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, top - thickness, 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      <extrudeGeometry args={[createHorizontalShape(vertices), { depth: thickness, bevelEnabled: false }]} />
      <SurfaceMaterial kind="concreto" element={element} color={color} ghost={ghost} />
      {selected && <SelectionEdges />}
    </mesh>
  )
}

export const slabModule: ElementModule = {
  type: 'slab',
  label: 'Laje',
  package: 'estrutural',
  defaultProps: {
    vertices: [],
    mode: 'teto',
    kind: 'macica',
    thickness: 0.1,
    steelRate: 80,
    color: CONCRETE_COLOR,
  },
  stickyProps: ['mode', 'kind', 'thickness', 'steelRate', 'color'],
  defaultName: (i) => `L${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'slab',
    name: name ?? 'Laje',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...slabModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  validate: (el) => {
    const { vertices } = getSlabProps(el)
    if (vertices.length < 3) return 'Laje precisa de pelo menos 3 vértices'
    if (isSelfIntersecting(vertices)) return 'Polígono com auto-interseção'
    return null
  },
  geometry: (el) => {
    const s = getSlabProps(el)
    return { vertices: s.vertices, thickness: s.thickness }
  },
  // Shoring (suspended slabs) or soil preparation (slabs on the ground) come from the slab rules.
  quantify: (el, ctx) => {
    const m = slabMeasures(el)
    const line = (code: string, qty: number, reason?: string) => {
      const l = lineFromCatalog(ctx.catalog, code, qty, 'laje', el.id, el.type)
      return reason ? because(l, reason) : l
    }
    if (m.precast) {
      return compactLines([
        line(CODES.precastSlab, m.area),
        primaryLine(line(CODES.concrete, m.concrete, 'capa de 4cm sobre as vigotas')),
        line(CODES.steel, m.steel, 'armadura de distribuição e negativos'),
      ])
    }
    if (m.ribbed) {
      const eq = formatNumber(m.concretePerM2 * 100, 1)
      return compactLines([
        line(CODES.ribbedForm, m.area, 'cubetas plásticas que moldam as nervuras'),
        line(CODES.ribbedDeck, m.area, 'tablado onde as cubetas se apoiam'),
        primaryLine(line(CODES.concrete, m.concrete, `nervuras + capa de 5cm ≈ ${eq}cm de espessura média`)),
        line(CODES.steel, m.steel, 'armadura das nervuras'),
        line(CODES.mesh, m.area, 'tela soldada na capa de concreto'),
        line(CODES.formFrame, m.perimeter * m.thickness, 'forma de borda em todo o contorno da laje'),
      ])
    }
    return compactLines(
      reinforcedConcreteLines(ctx, el, 'laje', m.concrete, { code: CODES.formSlab, area: m.area }, m.steelRate),
    )
  },
  adjustProps: (el, patch) => {
    // Switching type: suggest a typical height so a nervurada doesn't keep a maciça's 10cm.
    const kind = patch.kind as string | undefined
    if (!kind || kind === el.props.kind || patch.thickness != null) return patch
    return { ...patch, thickness: DEFAULT_THICKNESS[kind] ?? el.props.thickness }
  },
  propertiesSchema: [
    lookField,
    {
      key: 'mode',
      label: 'Posição',
      type: 'select',
      options: [
        { value: 'teto', label: 'Teto — no alto do pavimento' },
        { value: 'piso', label: 'Piso — na base do pavimento' },
      ],
    },
    {
      key: 'kind',
      label: 'Tipo',
      type: 'select',
      options: [
        { value: 'macica', label: 'Maciça (moldada no local)' },
        { value: 'trelicada', label: 'Pré-moldada treliçada + capa 4cm' },
        { value: 'nervurada', label: 'Nervurada com cubetas + capa 5cm' },
      ],
    },
    { key: 'thickness', label: 'Espessura / altura total', type: 'number', unit: 'm', min: 0.08, max: 0.6, step: 0.01 },
    steelRateField(80),
    { key: 'color', label: 'Cor', type: 'color' },
  ],
  tools: [
    {
      id: 'slab.draw',
      label: 'Laje',
      icon: 'slab',
      elementType: 'slab',
      onPointerDown: (event) =>
        polygonClick(event, 'da laje', (vertices) => {
          useEditorStore.getState().addElement(
            slabModule.create({ name: slabModule.defaultName(nextIndex('slab')), props: { ...stickyProps('slab'), vertices } }),
          )
        }),
    },
  ],
  Render: memo(SlabMesh),
}
