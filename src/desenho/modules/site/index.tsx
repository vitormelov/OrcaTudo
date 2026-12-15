import { memo } from 'react'
import { Line } from '@react-three/drei'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { pointInPolygon, polygonArea, polygonPerimeter, rectangleFromCorners } from '@/geometry/polygon'
import { createHorizontalShape } from '@/geometry/shape'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { defaultPlacement } from '@/utils/levels'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, materialKey, SELECTION_COLOR } from '@/modules/shared'
import { nextIndex, polygonClick } from '@/modules/drawing'

export interface SiteProps {
  vertices: Vec2[]
  /** Limpeza mecanizada (trator): vegetação, camada vegetal e pequenas árvores */
  limpezaMecanica: boolean
  /** Raspagem e limpeza manual do terreno */
  raspagem: boolean
  color: string
}

export function getSiteProps(el: ElementRecord): SiteProps {
  const p = el.props
  return {
    vertices: (p.vertices as Vec2[]) ?? [],
    limpezaMecanica: p.limpezaMecanica !== 'nao',
    raspagem: p.raspagem === 'sim',
    color: String(p.color ?? '#86efac'),
  }
}

/** Trees inside the lot, by what happens to them. */
export function siteTrees(el: ElementRecord, elements: ElementRecord[]) {
  const v = getSiteProps(el).vertices
  const trees = elements.filter((e) => e.type === 'tree' && pointInPolygon(e.props.position as Vec2, v))
  const out = trees.filter((t) => t.props.action !== 'manter')
  return { total: trees.length, remove: out.length, keep: trees.length - out.length }
}

export function siteMeasures(el: ElementRecord, elements: ElementRecord[] = useEditorStore.getState().elements) {
  const s = getSiteProps(el)
  return {
    ...s,
    area: polygonArea(s.vertices),
    perimeter: polygonPerimeter(s.vertices),
    sideCount: s.vertices.length,
    trees: siteTrees(el, elements),
  }
}

const noRaycast = () => null

function SiteMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const { vertices, color } = getSiteProps(element)
  if (vertices.length < 3) return null
  // Just above the invisible drawing plane at the level, so the lot itself can be clicked.
  const y = baseY + 0.003

  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, y, 0]}
        onClick={elementClick(element.id, onSelect, ghost)}
        userData={{ elementId: element.id }}
      >
        <extrudeGeometry args={[createHorizontalShape(vertices), { depth: 0.004, bevelEnabled: false }]} />
        <meshBasicMaterial
          key={materialKey(ghost)}
          color={color}
          transparent
          opacity={ghost ? 0.12 : selected ? 0.45 : 0.3}
          depthWrite={false}
        />
      </mesh>
      {/* A flat lot can't use Outlines (it would fill the whole area), so selection = solid blue border. */}
      <Line
        points={[...vertices, vertices[0]].map((v) => [v[0], y + 0.01, v[1]] as [number, number, number])}
        color={selected ? SELECTION_COLOR : '#15803d'}
        lineWidth={selected ? 3 : 2}
        dashed={!selected}
        dashSize={0.4}
        gapSize={0.2}
        raycast={noRaycast}
      />
    </group>
  )
}

function createSite(vertices: Vec2[]) {
  useEditorStore.getState().addElement(
    siteModule.create({
      name: siteModule.defaultName(nextIndex('site')),
      props: { vertices },
      // The lot is always on the ground level.
      placement: { levelId: useEditorStore.getState().levels.find((l) => l.index === 0)?.id ?? '', offset: 0 },
    }),
  )
}

export const siteModule: ElementModule = {
  type: 'site',
  label: 'Terreno',
  package: 'terreno',
  defaultProps: {
    vertices: [],
    limpezaMecanica: 'sim',
    raspagem: 'nao',
    color: '#86efac',
    tapumeMigrated: true,
  },
  defaultName: (i) => (i === 1 ? 'Terreno' : `Terreno ${i}`),
  create: ({ props, name, relations, placement }) => ({
    type: 'site',
    name: name ?? 'Terreno',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...siteModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? defaultPlacement(''),
  }),
  geometry: (el) => ({ vertices: getSiteProps(el).vertices }),
  // The lot itself costs nothing: limpeza, raspagem, placa and ligações are deduced by rules.
  quantify: () => [],
  propertiesSchema: [
    {
      key: 'limpezaMecanica',
      label: 'Limpeza mecânica (trator: mato, camada vegetal, arbustos)',
      type: 'select',
      options: [
        { value: 'sim', label: 'Sim, no terreno todo' },
        { value: 'nao', label: 'Não' },
      ],
    },
    {
      key: 'raspagem',
      label: 'Raspagem e limpeza manual',
      type: 'select',
      options: [
        { value: 'nao', label: 'Não' },
        { value: 'sim', label: 'Sim, no terreno todo' },
      ],
    },
    { key: 'color', label: 'Cor', type: 'color' },
  ],
  tools: [
    {
      id: 'site.rect',
      label: 'Terreno',
      icon: 'site',
      elementType: 'site',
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
        if (polygonArea(corners) < 1) {
          store.notify('Terreno pequeno demais')
          return
        }
        createSite(corners)
      },
    },
    {
      id: 'site.draw',
      label: 'Terreno irregular',
      icon: 'site-poly',
      elementType: 'site',
      onPointerDown: (event) => polygonClick(event, 'do terreno', createSite),
    },
  ],
  Render: memo(SiteMesh),
}
