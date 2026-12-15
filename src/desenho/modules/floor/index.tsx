import { memo } from 'react'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { compactLines, lineFromCatalog, primaryLine } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import {
  centroid2,
  isSelfIntersecting,
  polygonArea,
  polygonPerimeter,
} from '@/geometry/polygon'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { nextIndex, polygonClick } from '@/modules/drawing'
import { createHorizontalShape } from '@/geometry/shape'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { elementClick, ghostMaterial, materialKey, SelectionEdges } from '@/modules/shared'

/** Floor finish -> [piso code, rodapé code] */
const FINISH_CODES: Record<string, [string, string]> = {
  ceramica: ['08.001.001', '08.020.001'],
  porcelanato: ['08.001.010', '08.020.010'],
  cimento: ['08.001.020', '08.020.020'],
}

export interface FloorProps {
  vertices: Vec2[]
  thickness: number
  color: string
  finish: string
}

export function getFloorProps(el: ElementRecord): FloorProps {
  return {
    vertices: (el.props.vertices as Vec2[]) ?? [],
    thickness: Number(el.props.thickness ?? 0.1),
    color: String(el.props.color ?? '#a8a29e'),
    finish: String(el.props.finish ?? 'ceramica'),
  }
}

function FloorMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const { vertices, thickness, color } = getFloorProps(element)
  if (vertices.length < 3) return null

  const shape = createHorizontalShape(vertices)

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, baseY + 0.001, 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      <extrudeGeometry
        args={[
          shape,
          {
            depth: thickness,
            bevelEnabled: false,
          },
        ]}
      />
      <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={0.85} metalness={0} {...ghostMaterial(ghost)} />
      {selected && <SelectionEdges />}
    </mesh>
  )
}

const FloorRender = memo(FloorMesh)

export const floorModule: ElementModule = {
  type: 'floor',
  label: 'Piso',
  package: 'arquitetura',
  defaultProps: {
    vertices: [],
    thickness: 0.1,
    color: '#a8a29e',
    finish: 'ceramica',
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
    const { vertices, finish } = getFloorProps(el)
    const area = polygonArea(vertices)
    const perimeter = polygonPerimeter(vertices)
    const [floorCode, skirtingCode] = FINISH_CODES[finish] ?? FINISH_CODES.ceramica
    return compactLines([
      lineFromCatalog(ctx.catalog, '08.002.010', area, 'piso', el.id, el.type),
      primaryLine(lineFromCatalog(ctx.catalog, floorCode, area, 'piso', el.id, el.type)),
      primaryLine(lineFromCatalog(ctx.catalog, skirtingCode, perimeter, 'rodapé', el.id, el.type)),
    ])
  },
  propertiesSchema: [
    { key: 'thickness', label: 'Espessura', type: 'number', unit: 'm', min: 0.05, max: 0.5, step: 0.01 },
    { key: 'color', label: 'Cor', type: 'color' },
    {
      key: 'finish',
      label: 'Acabamento',
      type: 'select',
      options: [
        { value: 'ceramica', label: 'Cerâmica' },
        { value: 'porcelanato', label: 'Porcelanato' },
        { value: 'cimento', label: 'Cimento queimado' },
      ],
    },
  ],
  tools: [
    {
      id: 'floor.draw',
      label: 'Piso',
      icon: 'floor',
      elementType: 'floor',
      onPointerDown: (event) =>
        polygonClick(event, 'do piso', (vertices) => {
          useEditorStore.getState().addElement(
            floorModule.create({ name: floorModule.defaultName(nextIndex('floor')), props: { vertices } }),
          )
        }),
    },
  ],
  Render: FloorRender,
}
