import { memo, useMemo } from 'react'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { BASE, isExisting, type ElementPart } from '@/engine/existing'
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
  COLUMN_FINISHES,
  FinishSlab,
  MIN_VISUAL_THICKNESS,
  TrimSlab,
  finishColor,
  finishServiceTotals,
  normalizeFinishes,
  partColor,
  type ColumnFinish,
} from '@/modules/finishes'
import { FaceTags } from '@/modules/faceTags'
import { stickyProps } from '@/modules/sticky'
import { areaBetween, clipBox, clipLayout, finishLimits, layoutBands, lengthAt, TRIMS, type WallBand } from '@/geometry/wallBands'
import { activeWallTypeProps } from '@/modules/wall/wallTypes'

export const WALL_MATERIALS = [
  { value: 'bloco_ceramico', label: 'Bloco cerâmico' },
  { value: 'bloco_concreto', label: 'Bloco de concreto' },
  { value: 'tijolo', label: 'Tijolo maciço' },
  { value: 'drywall', label: 'Drywall padrão (ST)' },
  { value: 'drywall_ru', label: 'Drywall hidrofugante (RU)' },
  { value: 'bloco_gesso', label: 'Bloco de gesso' },
]

const MATERIAL_CODES: Record<string, string> = {
  bloco_ceramico: '04.010.001',
  bloco_concreto: '04.010.010',
  tijolo: '04.010.020',
  drywall: '04.010.030',
  drywall_ru: '04.010.031',
  bloco_gesso: '04.010.040',
}

/** Dry walls: no chapisco/reboco, they take paint (or tiles) straight on the board/block. */
export const DRY = ['drywall', 'drywall_ru', 'bloco_gesso']
/** Usual thickness of each wall type (m). */
export const TYPICAL_THICKNESS: Record<string, number> = {
  bloco_ceramico: 0.15,
  bloco_concreto: 0.15,
  tijolo: 0.15,
  drywall: 0.095,
  drywall_ru: 0.095,
  bloco_gesso: 0.07,
}
export const dropBaseCoat = (raw: unknown) => {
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

/** True when the wall was put together in the builder (each face in bands). */
export function hasFaceBands(el: ElementRecord): boolean {
  const fb = el.props.faceBands as Record<string, unknown> | undefined
  return !!fb && WALL_FACES.some((f) => Array.isArray(fb[f.id]))
}

/** Bands of one face, bottom to top. A wall without them is a single band to the top. */
export function wallBands(el: ElementRecord, face: string): WallBand[] {
  const raw = (el.props.faceBands as Record<string, unknown> | undefined)?.[face]
  const coat = String(el.props.finishColor ?? DEFAULT_FINISH_COLOR)
  if (Array.isArray(raw) && raw.length) {
    return (raw as WallBand[]).map((b) => ({
      top: b.top == null ? null : Number(b.top),
      layers: normalizeFinishes(b.layers),
      color: b.color || coat,
      trim: b.trim && b.trim.kind in TRIMS ? b.trim : null,
    }))
  }
  return [{ top: null, layers: faceLayers(el, face, wallFinishes(el)), color: coat }]
}

/** Thickness of a face's layers as drawn (thin ones are exaggerated to be seen). */
export const drawnThickness = (layers: string[]) =>
  COLUMN_FINISHES.filter((f) => layers.includes(f.id)).reduce((s, f) => s + Math.max(f.thickness, MIN_VISUAL_THICKNESS), 0)

/** How far the piece between bands stands out from the block: just past the thicker neighbour. */
export const trimDepth = (bands: { layers: string[] }[]) => Math.max(0, ...bands.map((b) => drawnThickness(b.layers))) + 0.004

/** Bands and pieces of a face where they really go: only the heights that are finished. */
export function wallLayout(el: ElementRecord, face: string) {
  const { height } = getWallProps(el)
  return clipLayout(layoutBands(wallBands(el, face), height), ...finishLimits(el.props.finishRange, face, height))
}

/** What each face takes: finish areas per band and metres of each separating piece. */
export function wallFaceMeasures(el: ElementRecord, elements: ElementRecord[]) {
  const w = getWallProps(el)
  const length = wallLength(w.start, w.end)
  const spans = wallOpeningSpans(el, elements)
  return WALL_FACES.map((f) => {
    const layout = wallLayout(el, f.id)
    // A single finish keeps the wall's own net area (what the panel shows).
    const single = layout.bands.length === 1 && layout.bands[0].y1 - layout.bands[0].y0 > w.height - 1e-6
    return {
      face: f,
      bands: layout.bands.map((b) => ({ ...b, area: single ? wallNetArea(el, elements) : areaBetween(length, b.y0, b.y1, spans) })),
      trims: layout.trims.map((t) => ({ ...t, length: lengthAt(length, (t.y0 + t.y1) / 2, spans) })),
    }
  })
}

const TRIM = 'separacao'

/** The masonry and, on each face, its layers and the piece between bands. */
export function wallParts(el: ElementRecord): ElementPart[] {
  const material = WALL_MATERIALS.find((m) => m.value === el.props.material)?.label ?? 'Bloco cerâmico'
  return [
    { id: BASE, label: `Parede (${material.toLowerCase()})`, body: true },
    ...WALL_FACES.flatMap((f) => {
      const bands = wallBands(el, f.id)
      return [
        ...COLUMN_FINISHES.filter((l) => bands.some((b) => b.layers.includes(l.id))).map((l) => ({ id: `${f.id}:${l.id}`, label: `${f.label}: ${l.label.toLowerCase()}` })),
        ...(bands.slice(0, -1).some((b) => b.trim) ? [{ id: `${f.id}:${TRIM}`, label: `${f.label}: peça entre as faixas` }] : []),
      ]
    }),
  ]
}

/** Look of the wall: the block it is made of. */
export function wallSurface(el: ElementRecord): SurfaceKind {
  const m = String(el.props.material ?? 'bloco_ceramico')
  return m in MATERIAL_CODES ? (m as SurfaceKind) : 'bloco_ceramico'
}

function WallMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const elements = useEditorStore((s) => s.elements)
  const { start, end, height, thickness, color } = getWallProps(element)
  const highlight = showsColor(element, 'material') ? color : null
  const length = wallLength(start, end)

  const boxes = useMemo(() => {
    const [extStart, extEnd] = wallEndExtensions(element, elements)
    return buildWallBoxes(length, height, wallOpeningSpans(element, elements), extStart, extEnd)
  }, [element, elements, length, height])

  const layouts = useMemo(
    () => ({ a: wallLayout(element, 'a'), b: wallLayout(element, 'b') }),
    [element],
  )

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
          layouts[face.id].bands.flatMap((band) => {
            const p = clipBox(b, band.y0, band.y1)
            if (!p) return []
            return faceSlabs(
              normalizeFinishes(band.layers),
              'x',
              face.sign,
              thickness / 2,
              p.z1 - p.z0,
              p.y1 - p.y0,
              (p.y0 + p.y1) / 2,
              (p.z0 + p.z1) / 2,
              false,
            ).map((s) => (
              <FinishSlab
                key={`${i}-${face.id}-${band.index}-${s.layer.id}`}
                layer={s.layer}
                color={partColor(element, `${face.id}:${s.layer.id}`, highlight ?? finishColor(s.layer, band.color))}
                position={s.position}
                size={s.size}
                ghost={ghost}
              />
            ))
          }),
        ),
      )}
      {/* Pieces between two bands (perfil, pastilha, filete). */}
      {boxes.flatMap((b, i) =>
        WALL_FACES.flatMap((face) => {
          const { bands, trims } = layouts[face.id]
          return trims.map((t, k) => {
            const p = clipBox(b, t.y0, t.y1)
            if (!p) return null
            const depth = trimDepth(bands)
            return (
              <TrimSlab
                key={`${i}-${face.id}-t${k}`}
                kind={t.kind}
                color={partColor(element, `${face.id}:${TRIM}`, highlight ?? t.color)}
                position={[face.sign * (thickness / 2 + depth / 2), (p.y0 + p.y1) / 2, (p.z0 + p.z1) / 2]}
                size={[depth, p.y1 - p.y0, p.z1 - p.z0]}
                ghost={ghost}
              />
            )
          })
        }),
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

/** Props that say what the wall is made of (its height is free to change). */
const MADE_OF = ['material', 'thickness', 'finishes', 'faceFinishes', 'faceBands', 'finishColor']

export type FaceBands = { a: WallBand[]; b: WallBand[] }

/** The same bands on another base: dry walls take no chapisco/reboco, masonry needs it. */
export function bandsForMaterial(faces: FaceBands, material: string): FaceBands {
  const dry = DRY.includes(material)
  const fix = (bands: WallBand[]) =>
    bands.map((b) => {
      const layers = normalizeFinishes(b.layers)
      if (dry) return { ...b, layers: dropBaseCoat(layers) as string[] }
      const bare = !layers.length || layers.includes('reboco') || layers.includes('gesso')
      return bare ? b : { ...b, layers: ['reboco', ...layers] }
    })
  return { a: fix(faces.a), b: fix(faces.b) }
}

/** What the next wall is made of: the saved wall being used, or the last configuration. */
const newWallProps = () => activeWallTypeProps() ?? stickyProps('wall')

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
    const fmt = (n: number) => n.toFixed(2).replace('.', ',')
    const faces = wallFaceMeasures(el, [el, ...openings])
    const services = finishServiceTotals(
      faces.flatMap(({ face, bands }) =>
        bands.map((b) => ({
          label: bands.length > 1 || b.y0 > 0 || b.y1 < w.height - 1e-6 ? `${face.label.toLowerCase()} de ${fmt(b.y0)} a ${fmt(b.y1)} m` : face.label.toLowerCase(),
          area: b.area,
          layers: normalizeFinishes(b.layers),
          done: (layer: ColumnFinish) => isExisting(el, `${face.id}:${layer}`),
        })),
      ),
      DRY.includes(w.material),
    )
    const trims = new Map<string, { qty: number; what: string; parts: string[] }>()
    for (const { face, trims: list } of faces) {
      if (isExisting(el, `${face.id}:${TRIM}`)) continue
      for (const t of list) {
        const { code, label } = TRIMS[t.kind]
        const cur = trims.get(code) ?? { qty: 0, what: label.toLowerCase(), parts: [] }
        cur.qty += t.length
        cur.parts.push(`${face.label.toLowerCase()} ${fmt(t.length)} m, a ${fmt(t.y0)} m do piso`)
        trims.set(code, cur)
      }
    }

    return compactLines([
      isExisting(el, BASE) ? null : primaryLine(lineFromCatalog(ctx.catalog, materialCode, netArea, 'parede', el.id, el.type)),
      ...services.map((svc) =>
        because(
          lineFromCatalog(ctx.catalog, svc.code, svc.qty, 'parede', el.id, el.type),
          `${svc.what}: ${fmt(svc.qty)} m² (${svc.parts.join(' + ')})`,
        ),
      ),
      ...[...trims].map(([code, t]) =>
        because(
          lineFromCatalog(ctx.catalog, code, t.qty, 'parede', el.id, el.type),
          `${t.what}: ${fmt(t.qty)} m (${t.parts.join(' + ')})`,
        ),
      ),
    ])
  },
  parts: wallParts,
  stickyProps: ['height', 'thickness', 'material', 'finishes', 'finishColor', 'color'],
  adjustProps: (el, patch) => {
    // Edited by hand: it is no longer the saved wall, so changes to that one leave it alone.
    if (el.props.wallTypeId && MADE_OF.some((k) => k in patch)) patch = { ...patch, wallTypeId: undefined }
    // Changing the wall type: typical thickness, and dry walls lose the chapisco/reboco.
    const material = patch.material as string | undefined
    if (!material || material === el.props.material) return patch
    const next: Record<string, unknown> = { ...patch }
    if (patch.thickness == null) next.thickness = TYPICAL_THICKNESS[material] ?? el.props.thickness
    if (DRY.includes(material)) {
      next.finishes = dropBaseCoat(wallFinishes(el))
      const ff = el.props.faceFinishes as Record<string, unknown> | undefined
      if (ff) next.faceFinishes = Object.fromEntries(Object.entries(ff).map(([k, v]) => [k, dropBaseCoat(v)]))
      if (hasFaceBands(el)) next.faceBands = bandsForMaterial(el.props.faceBands as FaceBands, material)
    } else if (DRY.includes(String(el.props.material))) {
      // Back to masonry: it needs the chapisco + reboco again under the paint.
      const all = wallFinishes(el)
      if (!all.includes('reboco') && !all.includes('gesso')) next.finishes = ['reboco', ...all]
      if (hasFaceBands(el)) next.faceBands = bandsForMaterial(el.props.faceBands as FaceBands, material)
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
      options: WALL_MATERIALS,
    },
    {
      key: 'finishColor',
      label: 'Cor do acabamento (pintura, textura, cerâmica, porcelanato)',
      type: 'color',
      showIf: (el) => {
        // Built in bands: each one has its own color.
        if (hasFaceBands(el)) return false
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
        return start ? wallModule.create({ props: { ...newWallProps(), start, end: at } }) : null
      },
      /** Chained drawing: each click ends one wall and starts the next. Esc finishes. */
      onPointerDown: (event) =>
        chainClick(event, (start, end) => {
          useEditorStore.getState().addElement(
            wallModule.create({ name: wallModule.defaultName(nextIndex('wall')), props: { ...newWallProps(), start, end } }),
          )
        }),
    },
  ],
  Render: WallRender,
}
