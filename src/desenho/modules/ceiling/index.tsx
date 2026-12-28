import { BASE, isExisting } from '@/engine/existing'
import { memo } from 'react'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { compactLines, lineFromCatalog, primaryLine } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { getFloorProps } from '@/modules/floor'
import { polygonArea } from '@/geometry/polygon'
import { useEditorStore } from '@/store/editorStore'
import { createHorizontalShape } from '@/geometry/shape'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import * as THREE from 'three'
import { elementClick, ghostMaterial, materialKey, SelectionEdges } from '@/modules/shared'

export interface CeilingProps {
  vertices: Vec2[]
  height: number
  thickness: number
  color: string
  model: string
}

export function getCeilingProps(el: ElementRecord): CeilingProps {
  return {
    vertices: (el.props.vertices as Vec2[]) ?? [],
    height: Number(el.props.height ?? 2.7),
    thickness: Number(el.props.thickness ?? 0.02),
    color: String(el.props.color ?? '#f5f5f4'),
    model: String(el.props.model ?? 'gesso'),
  }
}

function CeilingMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const { vertices, height, thickness, color } = getCeilingProps(element)
  if (vertices.length < 3) return null

  const shape = createHorizontalShape(vertices)

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, baseY + height, 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      <extrudeGeometry args={[shape, { depth: thickness, bevelEnabled: false }]} />
      <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={0.95} metalness={0} side={THREE.DoubleSide} {...ghostMaterial(ghost)} />
      {selected && <SelectionEdges />}
    </mesh>
  )
}

const CeilingRender = memo(CeilingMesh)

export const ceilingModule: ElementModule = {
  type: 'ceiling',
  label: 'Forro',
  package: 'arquitetura',
  defaultProps: {
    vertices: [],
    height: 2.7,
    thickness: 0.02,
    color: '#f5f5f4',
    model: 'gesso',
  },
  defaultName: (i) => `Forro ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'ceiling',
    name: name ?? 'Forro',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...ceilingModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => {
    const c = getCeilingProps(el)
    return { vertices: c.vertices, height: c.height, thickness: c.thickness }
  },
  quantify: (el, ctx) => {
    const { vertices, model } = getCeilingProps(el)
    const area = polygonArea(vertices)
    return compactLines(
      model === 'pvc'
        ? [isExisting(el, BASE) ? null : primaryLine(lineFromCatalog(ctx.catalog, '08.010.010', area, 'forro', el.id, el.type))]
        : [
            isExisting(el, BASE) ? null : primaryLine(lineFromCatalog(ctx.catalog, '08.010.001', area, 'forro', el.id, el.type)),
            isExisting(el, 'pintura') ? null : lineFromCatalog(ctx.catalog, '09.001.010', area, 'forro', el.id, el.type),
          ],
    )
  },
  parts: (el) => [
    { id: BASE, label: getCeilingProps(el).model === 'pvc' ? 'Forro de PVC' : 'Forro de gesso', body: true },
    ...(getCeilingProps(el).model === 'pvc' ? [] : [{ id: 'pintura', label: 'Pintura' }]),
  ],
  propertiesSchema: [
    {
      key: 'model',
      label: 'Tipo',
      type: 'select',
      options: [
        { value: 'gesso', label: 'Gesso acartonado + pintura' },
        { value: 'pvc', label: 'PVC em réguas' },
      ],
    },
    { key: 'height', label: 'Altura acima do pavimento', type: 'number', unit: 'm', min: 2, max: 5, step: 0.05 },
    { key: 'thickness', label: 'Espessura', type: 'number', unit: 'm', min: 0.01, max: 0.1, step: 0.005 },
    { key: 'color', label: 'Cor', type: 'color' },
  ],
  tools: [
    {
      id: 'ceiling.create',
      label: 'Forro',
      icon: 'ceiling',
      elementType: 'ceiling',
      /** Click a floor to create the ceiling over it */
      onPointerDown: (event) => {
        const store = useEditorStore.getState()
        const clicked = store.elements.find((e) => e.id === event.elementId)
        const floor =
          clicked?.type === 'floor'
            ? clicked
            : store.elements.find((e) => store.selectedIds.includes(e.id) && e.type === 'floor')
        if (!floor) {
          store.notify('Clique sobre um piso para criar o forro')
          return
        }
        createCeilingFromFloor(floor)
      },
    },
  ],
  Render: CeilingRender,
}

export function createCeilingFromFloor(floor: ElementRecord) {
  const store = useEditorStore.getState()
  const { vertices } = getFloorProps(floor)
  if (vertices.length < 3) return

  const existing = store.elements.find(
    (e) => e.type === 'ceiling' && e.relations.roomId === floor.id,
  )
  if (existing) {
    store.selectOne(existing.id)
    store.notify('Esse piso já tem forro')
    return
  }

  const count = store.elements.filter((e) => e.type === 'ceiling').length + 1
  store.addElement(
    ceilingModule.create({
      name: ceilingModule.defaultName(count),
      props: { vertices: structuredClone(vertices), height: 2.7 },
      relations: { roomId: floor.id, parentId: floor.id },
      placement: { ...floor.placement },
    }),
  )
}
