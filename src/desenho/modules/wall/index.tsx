import { memo, useMemo } from 'react'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog, primaryLine } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import {
  buildWallBoxes,
  getWallProps,
  wallCenter,
  wallEndExtensions,
  wallLength,
  wallOpeningSpans,
  wallYaw,
} from '@/geometry/wall'
import { useEditorStore } from '@/store/editorStore'
import { chainClick, nextIndex } from '@/modules/drawing'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { elementClick, SelectionEdges } from '@/modules/shared'
import { lookField, showsColor, SurfaceMaterial, type SurfaceKind } from '@/modules/appearance'
import {
  COLORED_FINISHES,
  DEFAULT_FINISH_COLOR,
  faceLayers,
  faceSlabs,
  FinishSlab,
  finishColor,
  finishServiceTotals,
  normalizeFinishes,
  type ColumnFinish,
} from '@/modules/finishes'
import { FaceTags } from '@/modules/faceTags'
import { stickyProps } from '@/modules/sticky'

const MATERIAL_CODES: Record<string, string> = {
  bloco_ceramico: '04.010.001',
  bloco_concreto: '04.010.010',
  tijolo: '04.010.020',
  drywall: '04.010.030',
  drywall_ru: '04.010.031',
  bloco_gesso: '04.010.040',
}

/** Dry walls: no chapisco/reboco, they take paint (or tiles) straight on the board/block. */
const DRY = ['drywall', 'drywall_ru', 'bloco_gesso']
/** Usual thickness of each wall type (m). */
const TYPICAL_THICKNESS: Record<string, number> = {
  bloco_ceramico: 0.15,
  bloco_concreto: 0.15,
  tijolo: 0.15,
  drywall: 0.095,
  drywall_ru: 0.095,
  bloco_gesso: 0.07,
}
const dropBaseCoat = (raw: unknown) => {
  const layers = normalizeFinishes(raw).filter((l) => l !== 'reboco' && l !== 'gesso')
  return layers.length ? layers : (['pintura'] as ColumnFinish[])
}

/** The two faces of a wall: A on one side, B on the other (tagged in 3D when selected). */
export const WALL_FACES = [
  { id: 'a', label: 'Face A', sign: 1 },
  { id: 'b', label: 'Face B', sign: -1 },
] as const

/** Area of one face, without the openings (m²). */
export function wallNetArea(el: ElementRecord, elements: ElementRecord[]): number {
  const w = getWallProps(el)
  let openingArea = 0
  for (const op of elements.filter((e) => e.relations.hostId === el.id)) {
    openingArea += Number(op.props.width ?? 0.8) * Number(op.props.height ?? 2.1)
  }
  return Math.max(0, wallLength(w.start, w.end) * w.height - openingArea)
}

/** Layers for both faces; older walls had a single "finish" choice. */
export function wallFinishes(el: ElementRecord): ColumnFinish[] {
  if (Array.isArray(el.props.finishes)) return normalizeFinishes(el.props.finishes)
  const old = String(el.props.finish ?? 'reboco')
  return old === 'gesso' ? ['gesso', 'pintura'] : old === 'aparente' ? [] : ['reboco', 'pintura']
}

/** Look of the wall: the block it is made of. */
function wallSurface(el: ElementRecord): SurfaceKind {
  const m = String(el.props.material ?? 'bloco_ceramico')
  return m in MATERIAL_CODES ? (m as SurfaceKind) : 'bloco_ceramico'
}

function WallMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const elements = useEditorStore((s) => s.elements)
  const { start, end, height, thickness, color } = getWallProps(element)
  const all = wallFinishes(element)
  const coat = String(element.props.finishColor ?? DEFAULT_FINISH_COLOR)
  const highlight = showsColor(element, 'material') ? color : null
  const length = wallLength(start, end)

  const boxes = useMemo(() => {
    const [extStart, extEnd] = wallEndExtensions(element, elements)
    return buildWallBoxes(length, height, wallOpeningSpans(element, elements), extStart, extEnd)
  }, [element, elements, length, height])

  if (length < 0.01) return null

  const center = wallCenter(start, end)
  const yaw = wallYaw(start, end)

  return (
    <group
      position={[center[0], baseY, center[2]]}
      rotation={[0, yaw, 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      {boxes.map((b, i) => (
        <mesh key={i} position={[0, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2]}>
          <boxGeometry args={[thickness, b.y1 - b.y0, b.z1 - b.z0]} />
          <SurfaceMaterial kind={wallSurface(element)} element={element} color={color} ghost={ghost} />
          {selected && <SelectionEdges />}
        </mesh>
      ))}
      {/* Finish layers on each face, over every solid piece (openings stay open). */}
      {boxes.flatMap((b, i) =>
        WALL_FACES.flatMap((face) =>
          faceSlabs(
            faceLayers(element, face.id, all),
            'x',
            face.sign,
            thickness / 2,
            b.z1 - b.z0,
            b.y1 - b.y0,
            (b.y0 + b.y1) / 2,
            (b.z0 + b.z1) / 2,
            false,
          ).map((s) => (
            <FinishSlab
              key={`${i}-${face.id}-${s.layer.id}`}
              layer={s.layer}
              color={highlight ?? finishColor(s.layer, coat)}
              position={s.position}
              size={s.size}
              ghost={ghost}
            />
          )),
        ),
      )}
      {selected && !ghost && (
        <FaceTags
          faces={WALL_FACES.map((f) => ({
            label: f.id.toUpperCase(),
            position: [f.sign * (thickness / 2 + 0.15), height / 2, 0] as [number, number, number],
          }))}
        />
      )}
    </group>
  )
}

const WallRender = memo(WallMesh)

export const wallModule: ElementModule = {
  type: 'wall',
  label: 'Parede',
  package: 'arquitetura',
  defaultProps: {
    height: 2.8,
    thickness: 0.15,
    material: 'bloco_ceramico',
    color: '#d6d3d1',
    finishes: ['reboco', 'pintura'],
    finishColor: DEFAULT_FINISH_COLOR,
    start: [0, 0],
    end: [1, 0],
  },
  defaultName: (i) => `Parede ${i}`,
  create: ({ props, name, relations, placement }) => {
    const start = (props?.start as Vec2) ?? [0, 0]
    const end = (props?.end as Vec2) ?? [1, 0]
    const center = wallCenter(start, end)
    return {
      type: 'wall',
      name: name ?? 'Parede',
      transform: {
        ...IDENTITY_TRANSFORM,
        position: center,
        rotation: [0, wallYaw(start, end), 0],
      },
      props: {
        ...wallModule.defaultProps,
        ...props,
        start,
        end,
      },
      relations: relations ?? {},
      placement: placement ?? defaultPlacement(''),
    }
  },
  geometry: (el) => {
    const w = getWallProps(el)
    return {
      start: [w.start[0], 0, w.start[1]],
      end: [w.end[0], 0, w.end[1]],
      height: w.height,
      thickness: w.thickness,
    }
  },
  quantify: (el, ctx) => {
    const w = getWallProps(el)
    const length = wallLength(w.start, w.end)
    const openings = ctx.getByHost(el.id)
    let openingArea = 0
    for (const op of openings) {
      const ow = Number(op.props.width ?? 0.8)
      const oh = Number(op.props.height ?? 2.1)
      openingArea += ow * oh
    }
    const grossArea = length * w.height
    const netArea = Math.max(0, grossArea - openingArea)
    const materialCode = MATERIAL_CODES[w.material] ?? MATERIAL_CODES.bloco_ceramico
    const all = wallFinishes(el)
    const services = finishServiceTotals(
      WALL_FACES.map((f) => ({ label: f.label.toLowerCase(), area: netArea, layers: faceLayers(el, f.id, all) })),
      DRY.includes(w.material),
    )
    const fmt = (n: number) => n.toFixed(2).replace('.', ',')

    return compactLines([
      primaryLine(lineFromCatalog(ctx.catalog, materialCode, netArea, 'parede', el.id, el.type)),
      ...services.map((svc) =>
        because(
          lineFromCatalog(ctx.catalog, svc.code, svc.qty, 'parede', el.id, el.type),
          `${svc.what}: ${fmt(svc.qty)} m² (${svc.parts.join(' + ')})`,
        ),
      ),
    ])
  },
  stickyProps: ['height', 'thickness', 'material', 'finishes', 'finishColor', 'color'],
  adjustProps: (el, patch) => {
    // Changing the wall type: typical thickness, and dry walls lose the chapisco/reboco.
    const material = patch.material as string | undefined
    if (!material || material === el.props.material) return patch
    const next: Record<string, unknown> = { ...patch }
    if (patch.thickness == null) next.thickness = TYPICAL_THICKNESS[material] ?? el.props.thickness
    if (DRY.includes(material)) {
      next.finishes = dropBaseCoat(wallFinishes(el))
      const ff = el.props.faceFinishes as Record<string, unknown> | undefined
      if (ff) next.faceFinishes = Object.fromEntries(Object.entries(ff).map(([k, v]) => [k, dropBaseCoat(v)]))
    } else if (DRY.includes(String(el.props.material))) {
      // Back to masonry: it needs the chapisco + reboco again under the paint.
      const all = wallFinishes(el)
      if (!all.includes('reboco') && !all.includes('gesso')) next.finishes = ['reboco', ...all]
    }
    return next
  },
  propertiesSchema: [
    lookField,
    { key: 'height', label: 'Altura', type: 'number', unit: 'm', min: 2, max: 6, step: 0.05 },
    { key: 'thickness', label: 'Espessura', type: 'number', unit: 'm', min: 0.05, max: 0.4, step: 0.005 },
    { key: 'color', label: 'Cor', type: 'color' },
    {
      key: 'material',
      label: 'Material',
      type: 'select',
      options: [
        { value: 'bloco_ceramico', label: 'Bloco cerâmico' },
        { value: 'bloco_concreto', label: 'Bloco de concreto' },
        { value: 'tijolo', label: 'Tijolo maciço' },
        { value: 'drywall', label: 'Drywall padrão (ST)' },
        { value: 'drywall_ru', label: 'Drywall hidrofugante (RU)' },
        { value: 'bloco_gesso', label: 'Bloco de gesso' },
      ],
    },
    {
      key: 'finishColor',
      label: 'Cor do acabamento (pintura, textura, porcelanato)',
      type: 'color',
      showIf: (el) => {
        const all = wallFinishes(el)
        return WALL_FACES.some((f) => faceLayers(el, f.id, all).some((l) => COLORED_FINISHES.includes(l)))
      },
    },
  ],
  tools: [
    {
      id: 'wall.draw',
      label: 'Parede',
      icon: 'wall',
      elementType: 'wall',
      preview: (at, draft) => {
        const start = draft[draft.length - 1]
        return start ? wallModule.create({ props: { ...stickyProps('wall'), start, end: at } }) : null
      },
      /** Chained drawing: each click ends one wall and starts the next. Esc finishes. */
      onPointerDown: (event) =>
        chainClick(event, (start, end) => {
          useEditorStore.getState().addElement(
            wallModule.create({ name: wallModule.defaultName(nextIndex('wall')), props: { ...stickyProps('wall'), start, end } }),
          )
        }),
    },
  ],
  Render: WallRender,
}
