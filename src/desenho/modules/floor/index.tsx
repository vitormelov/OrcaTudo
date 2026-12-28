import { EXISTING_COLOR, isExisting } from '@/engine/existing'
import { memo, useMemo } from 'react'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog, primaryLine } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import {
  centroid2,
  isSelfIntersecting,
  polygonArea,
} from '@/geometry/polygon'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { nextIndex, polygonClick } from '@/modules/drawing'
import { createHorizontalShape } from '@/geometry/shape'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { getWallProps, wallLength, wallOpeningSpans } from '@/geometry/wall'
import { floorSides, sideSkirting } from '@/geometry/skirting'
import { drawnThickness, WALL_FACES, wallLayout } from '@/modules/wall'
import { stickyProps } from '@/modules/sticky'
import { activeFloorTypeProps } from '@/modules/floor/floorTypes'
import { LayerMaterial } from '@/modules/floor/LayerMaterial'
import { SkirtingMarks } from '@/modules/floor/SkirtingMarks'
import {
  finishOf,
  isFinish,
  layerDef,
  normalizeLayers,
  skirtingDef,
  totalThickness,
  usualSkirting,
  type SkirtingDef,
} from '@/modules/floor/layers'
import { elementClick, ghostMaterial, materialKey, SelectionEdges } from '@/modules/shared'

export interface FloorProps {
  vertices: Vec2[]
  /** Total, m */
  thickness: number
  /** Color of the finish */
  color: string
  /** Bottom to top */
  layers: string[]
  skirting: SkirtingDef | null
}

export function getFloorProps(el: ElementRecord): FloorProps {
  const p = el.props
  // Older floors: contrapiso + finish, with a total thickness.
  const layers = Array.isArray(p.layers) ? normalizeLayers(p.layers) : ['contrapiso', String(p.finish ?? 'ceramica')]
  const finish = finishOf(layers)
  return {
    vertices: (p.vertices as Vec2[]) ?? [],
    thickness: Array.isArray(p.layers) ? totalThickness(layers) : Number(p.thickness ?? 0.1),
    color: String(p.color ?? layerDef(finish ?? '')?.color ?? '#a8a29e'),
    layers,
    skirting: skirtingDef(p.skirting === undefined ? usualSkirting(finish) : (p.skirting as string | null)),
  }
}

/** The floor's layers with the height of each, from the level up (m). */
export function floorStack(el: ElementRecord) {
  const { layers, thickness, color } = getFloorProps(el)
  // Older floors keep their total: the first layer takes the difference.
  let y = 0
  const extra = thickness - totalThickness(layers)
  return layers.map((id, i) => {
    const def = layerDef(id)!
    const h = Math.max(0.0005, def.thickness + (i === 0 ? extra : 0))
    const out = { def, y, h, color: isExisting(el, id) ? EXISTING_COLOR : isFinish(id) ? color : def.color }
    y += h
    return out
  })
}

/** Sides of the floor and where each one meets a wall of its level. */
export function floorSidesOf(el: ElementRecord, elements: ElementRecord[]) {
  const walls = elements
    .filter((w) => w.type === 'wall' && w.placement.levelId === el.placement.levelId)
    .map((w) => {
      const p = getWallProps(w)
      const length = wallLength(p.start, p.end)
      const coat = Math.max(...WALL_FACES.map((f) => drawnThickness(wallLayout(w, f.id).bands.find((b) => b.y0 < 0.05)?.layers ?? [])))
      return {
        start: p.start,
        end: p.end,
        half: p.thickness / 2 + coat,
        gaps: wallOpeningSpans(w, elements)
          .filter((o) => o.y0 < 0.05)
          .map((o): [number, number] => [o.z0 + length / 2, o.z1 + length / 2]),
      }
    })
  const marks = (el.props.skirtingSides as Record<string, boolean> | undefined) ?? {}
  return floorSides(getFloorProps(el).vertices, walls).map((side) => {
    const spans = sideSkirting(side, marks[side.index])
    return { ...side, mark: marks[side.index] as boolean | undefined, skirting: spans, meters: spans.reduce((s, x) => s + x.to - x.from, 0) }
  })
}

/** Marks a side of the floor: with skirting or without. */
export function toggleSkirting(id: string, index: number) {
  const { elements, updateElementProps } = useEditorStore.getState()
  const el = elements.find((e) => e.id === id)
  if (!el) return
  const side = floorSidesOf(el, elements)[index]
  const on = side.mark ?? side.wall
  updateElementProps(id, { skirtingSides: { ...(el.props.skirtingSides as object | undefined), [index]: !on } })
}

function FloorMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const elements = useEditorStore((s) => s.elements)
  const { vertices, thickness, skirting } = getFloorProps(element)
  const shape = useMemo(() => createHorizontalShape(vertices), [vertices])
  const stack = useMemo(() => floorStack(element), [element])
  const sides = useMemo(() => floorSidesOf(element, elements), [element, elements])
  if (vertices.length < 3) return null

  return (
    <group position={[0, baseY + 0.001, 0]} onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
      {stack.map((l, i) => (
        <mesh key={`${i}-${l.def.id}`} rotation={[-Math.PI / 2, 0, 0]} position={[0, l.y, 0]}>
          <extrudeGeometry args={[shape, { depth: l.h, bevelEnabled: false }]} />
          <LayerMaterial look={l.def.look} color={l.color} ghost={ghost} />
          {selected && i === stack.length - 1 && <SelectionEdges />}
        </mesh>
      ))}
      {skirting &&
        sides.flatMap((s) =>
          s.skirting.map((p, k) => {
            const mid = (p.from + p.to) / 2
            const out = p.inset + skirting.thickness / 2
            const d = [(s.b[0] - s.a[0]) / s.length, (s.b[1] - s.a[1]) / s.length]
            return (
              <mesh
                key={`${s.index}-${k}`}
                position={[s.a[0] + d[0] * mid + s.inward[0] * out, thickness + skirting.height / 2, s.a[1] + d[1] * mid + s.inward[1] * out]}
                rotation={[0, Math.atan2(-d[1], d[0]), 0]}
              >
                <boxGeometry args={[p.to - p.from, skirting.height, skirting.thickness]} />
                <meshStandardMaterial key={materialKey(ghost)} color={isExisting(element, 'rodape') ? EXISTING_COLOR : skirting.color} roughness={0.5} {...ghostMaterial(ghost)} />
              </mesh>
            )
          }),
        )}
      {selected && !ghost && skirting && <SkirtingMarks id={element.id} sides={sides} y={thickness + 0.02} />}
    </group>
  )
}

const FloorRender = memo(FloorMesh)

export const floorModule: ElementModule = {
  type: 'floor',
  label: 'Piso',
  package: 'arquitetura',
  defaultProps: {
    vertices: [],
    layers: ['contrapiso', 'ceramica'],
    color: layerDef('ceramica')!.color,
  },
  defaultName: (i) => `Piso ${i}`,
  create: ({ props, name, relations, placement }) => {
    const vertices = (props?.vertices as Vec2[]) ?? []
    const c = centroid2(vertices)
    return {
      type: 'floor',
      name: name ?? 'Piso',
      transform: {
        ...IDENTITY_TRANSFORM,
        position: [0, 0, 0],
      },
      props: {
        ...floorModule.defaultProps,
        ...props,
        vertices,
        _centroid: c,
      },
      relations: relations ?? {},
      placement: placement ?? defaultPlacement(''),
    }
  },
  validate: (el) => {
    const { vertices } = getFloorProps(el)
    if (vertices.length < 3) return 'Piso precisa de pelo menos 3 vértices'
    if (isSelfIntersecting(vertices)) return 'Polígono com auto-interseção'
    return null
  },
  geometry: (el) => {
    const { vertices, thickness } = getFloorProps(el)
    return { vertices, thickness }
  },
  quantify: (el, ctx) => {
    const { vertices, layers, skirting } = getFloorProps(el)
    const area = polygonArea(vertices)
    const finish = finishOf(layers)
    const main = finish ?? layers[layers.length - 1]
    // The same layer twice is the same service with twice the area.
    const times = new Map<string, number>()
    for (const l of layers) times.set(l, (times.get(l) ?? 0) + 1)
    const sides = skirting ? floorSidesOf(el, ctx.elements).filter((s) => s.meters > 0) : []
    const meters = sides.reduce((s, x) => s + x.meters, 0)
    const fmt = (n: number) => n.toFixed(2).replace('.', ',')
    return compactLines([
      ...[...times].map(([id, n]) => {
        if (isExisting(el, id)) return null
        const item = lineFromCatalog(ctx.catalog, layerDef(id)!.code, area * n, 'piso', el.id, el.type)
        const line = n > 1 ? because(item, `${n} camadas de ${fmt(area)} m²`) : item
        return id === main ? primaryLine(line) : line
      }),
      skirting && meters > 0 && !isExisting(el, 'rodape')
        ? primaryLine(
            because(
              lineFromCatalog(ctx.catalog, skirting.code, meters, 'rodapé', el.id, el.type),
              `rodapé nos lados marcados, sem as portas: ${sides.map((s) => `lado ${s.index + 1} ${fmt(s.meters)} m`).join(' + ')}`,
            ),
          )
        : null,
    ])
  },
  parts: (el) => {
    const { layers, skirting } = getFloorProps(el)
    return [
      ...[...new Set(layers)].map((id) => ({ id, label: layerDef(id)!.label, body: !isFinish(id) })),
      ...(skirting ? [{ id: 'rodape', label: `Rodapé ${skirting.label.toLowerCase()}` }] : []),
    ]
  },
  stickyProps: ['layers', 'color', 'skirting'],
  adjustProps: (el, patch) =>
    // Edited by hand: it is no longer the saved floor, so changes to that one leave it alone.
    el.props.floorTypeId && ['layers', 'color', 'skirting'].some((k) => k in patch) ? { ...patch, floorTypeId: undefined } : patch,
  // Its layers and skirting have their own card in the panel.
  propertiesSchema: [],
  tools: [
    {
      id: 'floor.draw',
      label: 'Piso',
      icon: 'floor',
      elementType: 'floor',
      onPointerDown: (event) =>
        polygonClick(event, 'do piso', (vertices) => {
          useEditorStore.getState().addElement(
            floorModule.create({ name: floorModule.defaultName(nextIndex('floor')), props: { ...(activeFloorTypeProps() ?? stickyProps('floor')), vertices } }),
          )
        }),
    },
  ],
  Render: FloorRender,
}
