import { BASE, isExisting } from '@/engine/existing'
import { memo } from 'react'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { wallCenter, wallLength, wallYaw } from '@/geometry/wall'
import { defaultPlacement } from '@/utils/levels'
import { elementClick, SelectionEdges } from '@/modules/shared'
import { lookField, showsColor, SurfaceMaterial } from '@/modules/appearance'
import {
  COLORED_FINISHES,
  DEFAULT_FINISH_COLOR,
  faceLayers,
  faceSlabs,
  FinishSlab,
  finishColor,
  finishServiceTotals,
  partColor,
  pieceParts,
  normalizeFinishes,
} from '@/modules/finishes'
import { FaceTags } from '@/modules/faceTags'
import { stickyProps } from '@/modules/sticky'
import { chainClick, nextIndex } from '@/modules/drawing'
import {
  CODES,
  CONCRETE_COLOR,
  reinforcedConcreteLines,
  steelRateField,
  useLevelTop,
} from '@/modules/structure/common'

export interface BeamProps {
  start: Vec2
  end: Vec2
  width: number
  height: number
  steelRate: number
  color: string
}

export function getBeamProps(el: ElementRecord): BeamProps {
  const p = el.props
  return {
    start: (p.start as Vec2) ?? [0, 0],
    end: (p.end as Vec2) ?? [1, 0],
    width: Number(p.width ?? 0.15),
    height: Number(p.height ?? 0.4),
    steelRate: Number(p.steelRate ?? 95),
    color: String(p.color ?? CONCRETE_COLOR),
  }
}

/**
 * Faces of a beam that can be revestidas: the two sides (A and B, tagged in 3D when selected)
 * and the bottom. The top is under the slab and the ends go into the columns.
 */
export const BEAM_FACES = [
  { id: 'a', label: 'A', axis: 'x', sign: 1 },
  { id: 'b', label: 'B', axis: 'x', sign: -1 },
  { id: 'fundo', label: 'Fundo', axis: 'y', sign: -1 },
] as const

export function beamMeasures(el: ElementRecord) {
  const b = getBeamProps(el)
  const length = wallLength(b.start, b.end)
  const concrete = b.width * b.height * length
  const all = normalizeFinishes(el.props.finishes)
  const faces = BEAM_FACES.map((f) => ({
    id: f.id as string,
    label: f.id === 'fundo' ? 'fundo' : `lateral ${f.label}`,
    area: (f.axis === 'y' ? b.width : b.height) * length,
    layers: faceLayers(el, f.id, all),
  }))
  return {
    ...b,
    length,
    concrete,
    finishes: all,
    finishColor: String(el.props.finishColor ?? DEFAULT_FINISH_COLOR),
    faces,
    finishArea: faces.reduce((sum, f) => sum + (f.layers.length ? f.area : 0), 0),
    // Bottom + two sides
    form: (b.width + 2 * b.height) * length,
    steel: concrete * b.steelRate,
  }
}

function BeamMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  // Beams hang from the top of the story (under the slab above).
  const top = useLevelTop(element)
  const b = getBeamProps(element)
  const length = wallLength(b.start, b.end)
  if (length < 0.01) return null
  const center = wallCenter(b.start, b.end)
  const all = normalizeFinishes(element.props.finishes)
  const coat = String(element.props.finishColor ?? DEFAULT_FINISH_COLOR)
  const highlight = showsColor(element, 'material') ? b.color : null
  const slabs = BEAM_FACES.flatMap((face) =>
    faceSlabs(
      faceLayers(element, face.id, all),
      face.axis,
      face.sign,
      face.axis === 'y' ? b.height / 2 : b.width / 2,
      face.axis === 'y' ? b.width : length,
      face.axis === 'y' ? length : b.height,
      0,
      0,
      face.axis === 'y',
    ).map((s, i, list) => ({ ...s, key: `${face.id}-${s.layer.id}`, outer: i === list.length - 1 })),
  )
  return (
    <group
      position={[center[0], top - b.height / 2, center[2]]}
      rotation={[0, wallYaw(b.start, b.end), 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      <mesh>
        <boxGeometry args={[b.width, b.height, length]} />
        <SurfaceMaterial kind="concreto" element={element} color={b.color} roughness={0.85} ghost={ghost} />
        {selected && <SelectionEdges />}
      </mesh>
      {slabs.map((s) => (
        <FinishSlab
          key={s.key}
          layer={s.layer}
          color={partColor(element, s.layer.id, highlight ?? finishColor(s.layer, coat))}
          position={s.position}
          size={s.size}
          ghost={ghost}
          selected={selected && s.outer}
        />
      ))}
      {selected && !ghost && (
        <FaceTags
          faces={[
            { label: 'A', position: [b.width / 2 + 0.15, 0, 0] },
            { label: 'B', position: [-b.width / 2 - 0.15, 0, 0] },
            { label: 'Fundo', position: [0, -b.height / 2 - 0.12, 0] },
          ]}
        />
      )}
    </group>
  )
}

export const beamModule: ElementModule = {
  type: 'beam',
  label: 'Viga',
  package: 'estrutural',
  defaultProps: {
    start: [0, 0],
    end: [1, 0],
    width: 0.15,
    height: 0.4,
    steelRate: 95,
    color: CONCRETE_COLOR,
  },
  stickyProps: ['width', 'height', 'steelRate', 'finishes', 'finishColor', 'color'],
  defaultName: (i) => `V${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'beam',
    name: name ?? 'Viga',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...beamModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => {
    const b = getBeamProps(el)
    return {
      start: [b.start[0], 0, b.start[1]],
      end: [b.end[0], 0, b.end[1]],
      height: b.height,
      thickness: b.width,
    }
  },
  quantify: (el, ctx) => {
    const m = beamMeasures(el)
    const f = (n: number) => n.toFixed(2).replace('.', ',')
    return compactLines([
      ...(isExisting(el, BASE) ? [] : reinforcedConcreteLines(ctx, el, 'viga', m.concrete, { code: CODES.formFrame, area: m.form }, m.steelRate)),
      ...finishServiceTotals(m.faces.map((x) => ({ ...x, done: (l) => isExisting(el, l) }))).map((svc) =>
        because(
          lineFromCatalog(ctx.catalog, svc.code, svc.qty, 'viga', el.id, el.type),
          `${svc.what}: ${f(svc.qty)} m² (${svc.parts.join(' + ')})`,
        ),
      ),
    ])
  },
  parts: (el) => pieceParts('Viga (concreto, forma e aço)', beamMeasures(el).faces),
  propertiesSchema: [
    lookField,
    { key: 'width', label: 'Largura b', type: 'number', unit: 'm', min: 0.12, max: 0.6, step: 0.01 },
    { key: 'height', label: 'Altura h', type: 'number', unit: 'm', min: 0.2, max: 1.5, step: 0.05 },
    steelRateField(95),
    { key: 'color', label: 'Cor', type: 'color' },
    {
      key: 'finishColor',
      label: 'Cor do acabamento (pintura, textura, porcelanato)',
      type: 'color',
      showIf: (el) => beamMeasures(el).faces.some((f) => f.layers.some((l) => COLORED_FINISHES.includes(l))),
    },
  ],
  tools: [
    {
      id: 'beam.draw',
      label: 'Viga',
      icon: 'beam',
      elementType: 'beam',
      preview: (at, draft) => {
        const start = draft[draft.length - 1]
        return start ? beamModule.create({ props: { ...stickyProps('beam'), start, end: at } }) : null
      },
      onPointerDown: (event) =>
        chainClick(event, (start, end) => {
          useEditorStore.getState().addElement(
            beamModule.create({ name: beamModule.defaultName(nextIndex('beam')), props: { ...stickyProps('beam'), start, end } }),
          )
        }),
    },
  ],
  Render: memo(BeamMesh),
}
