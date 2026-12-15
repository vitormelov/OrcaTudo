import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { Line } from '@react-three/drei'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { polygonArea, polygonPerimeter, rectangleFromCorners } from '@/geometry/polygon'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, ghostMaterial, materialKey, SELECTION_COLOR } from '@/modules/shared'
import { nextIndex, polygonClick } from '@/modules/drawing'
import { stickyProps } from '@/modules/sticky'
import { formatNumber } from '@/utils/format'

/*
 * Calçada / área de brita no canteiro: a free area (retângulo ou polígono) paved with brita,
 * concreto or just compacted soil, billed by area. For calçadas, pátios, acessos.
 */

export const PAVING_MATERIALS = {
  brita: { label: 'Brita compactada (e = 10 cm)', code: '01.008.001', color: '#a8a29e' },
  lastro: { label: 'Lastro de brita (e = 5 cm)', code: '03.003.010', color: '#b8b2aa' },
  concreto: { label: 'Calçada de concreto (e = 8 cm)', code: '01.008.010', color: '#d6d3d1' },
  terra: { label: 'Terra compactada', code: '03.003.001', color: '#b08d64' },
} as const
type PavingMaterial = keyof typeof PAVING_MATERIALS

const groundLevelId = () => useEditorStore.getState().levels.find((l) => l.index === 0)?.id ?? ''

export function getPavingProps(el: ElementRecord) {
  const p = el.props
  const material: PavingMaterial = (p.material as PavingMaterial) in PAVING_MATERIALS ? (p.material as PavingMaterial) : 'brita'
  const vertices = (p.vertices as Vec2[]) ?? []
  return { vertices, material, area: polygonArea(vertices), perimeter: polygonPerimeter(vertices) }
}

function PavingMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const m = getPavingProps(element)
  const k = PAVING_MATERIALS[m.material]
  const thick = m.material === 'terra' ? 0.02 : m.material === 'lastro' ? 0.05 : m.material === 'concreto' ? 0.08 : 0.1
  const geometry = useMemo(() => {
    if (m.vertices.length < 3) return null
    // Shape in (x, -z) then laid flat: extruded upwards by the thickness.
    const shape = new THREE.Shape(m.vertices.map(([x, z]) => new THREE.Vector2(x, -z)))
    const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false })
    g.rotateX(-Math.PI / 2)
    return g
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(m.vertices), thick])
  if (!geometry) return null
  const outline = [...m.vertices, m.vertices[0]].map(([x, z]) => [x, thick + 0.005, z] as [number, number, number])
  return (
    <group position={[0, baseY, 0]} onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
      <mesh geometry={geometry}>
        <meshStandardMaterial key={materialKey(ghost)} color={k.color} roughness={0.95} {...ghostMaterial(ghost)} />
      </mesh>
      <Line points={outline} color={selected ? SELECTION_COLOR : '#78716c'} lineWidth={selected ? 2.5 : 1} raycast={() => null} />
    </group>
  )
}

function createPaving(vertices: Vec2[]) {
  useEditorStore.getState().addElement(
    pavingModule.create({
      name: `Calçada ${nextIndex('paving')}`,
      props: { ...stickyProps('paving'), vertices },
    }),
  )
}

export const pavingModule: ElementModule = {
  type: 'paving',
  label: 'Calçada / área de brita',
  package: 'terreno',
  defaultProps: { vertices: [], material: 'brita' },
  stickyProps: ['material'],
  defaultName: (i) => `Calçada ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'paving',
    name: name ?? 'Calçada',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...pavingModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? { levelId: groundLevelId(), offset: 0 },
  }),
  geometry: (el) => ({ vertices: getPavingProps(el).vertices }),
  quantify: (el, ctx) => {
    const m = getPavingProps(el)
    const k = PAVING_MATERIALS[m.material]
    const line = because(
      lineFromCatalog(ctx.catalog, k.code, Math.round(m.area * 100) / 100, 'canteiro', el.id, el.type),
      `${el.name}: ${formatNumber(m.area, 2)} m² de ${k.label.toLowerCase()}`,
    )
    return compactLines([line ? { ...line, primary: true } : null])
  },
  propertiesSchema: [
    {
      key: 'material',
      label: 'Revestimento',
      type: 'select',
      options: (Object.keys(PAVING_MATERIALS) as PavingMaterial[]).map((m) => ({ value: m, label: PAVING_MATERIALS[m].label })),
    },
  ],
  tools: [
    {
      id: 'paving.rect',
      label: 'Calçada / brita retangular',
      icon: 'paving',
      elementType: 'paving',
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
        if (polygonArea(corners) < 0.1) {
          store.notify('Área pequena demais')
          return
        }
        createPaving(corners)
      },
    },
    {
      id: 'paving.draw',
      label: 'Calçada / brita irregular',
      icon: 'paving-poly',
      elementType: 'paving',
      onPointerDown: (event) => polygonClick(event, 'da calçada', createPaving),
    },
  ],
  Render: memo(PavingMesh),
}
