import { memo } from 'react'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, ghostMaterial, materialKey, SelectionEdges } from '@/modules/shared'
import { nextIndex } from '@/modules/drawing'
import { stickyProps } from '@/modules/sticky'
import { SiteLabel } from '@/modules/site/SiteLabel'

/*
 * Árvore no terreno: placed with a click where it stands. "Retirar" bills the corte e
 * destocamento by the size of the trunk; "manter" costs nothing and shows it must stay.
 */

export const TREE_SIZES = {
  pequena: { label: 'Pequena (tronco até 15 cm)', trunk: 0.12, height: 3.5, crown: 1.1, code: '01.001.010' },
  media: { label: 'Média (tronco de 15 a 30 cm)', trunk: 0.24, height: 6, crown: 2, code: '01.001.011' },
  grande: { label: 'Grande (tronco acima de 30 cm)', trunk: 0.45, height: 9, crown: 3.2, code: '01.001.012' },
} as const
export type TreeSize = keyof typeof TREE_SIZES

const groundLevelId = () => useEditorStore.getState().levels.find((l) => l.index === 0)?.id ?? ''

export function getTreeProps(el: ElementRecord) {
  const p = el.props
  const size: TreeSize = (p.size as TreeSize) in TREE_SIZES ? (p.size as TreeSize) : 'media'
  return { position: (p.position as Vec2) ?? [0, 0], size, remove: p.action !== 'manter' }
}

function TreeMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const t = getTreeProps(element)
  const k = TREE_SIZES[t.size]
  const trunkH = k.height * 0.45
  const mat = (color: string, rough = 0.9) => (
    <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={rough} {...ghostMaterial(ghost)} />
  )
  // Seeded variation so a row of trees doesn't look stamped.
  let h = 0
  for (const ch of element.id) h = (h * 31 + ch.charCodeAt(0)) | 0
  const tilt = ((Math.abs(h) % 7) - 3) * 0.08
  const green = ['#3f7d3a', '#4d8b3f', '#356e33', '#5a9445'][Math.abs(h) % 4]
  return (
    <group
      position={[t.position[0], baseY, t.position[1]]}
      rotation={[0, tilt * 4, 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      {/* tronco */}
      <mesh position={[0, trunkH / 2, 0]}>
        <cylinderGeometry args={[k.trunk * 0.38, k.trunk / 2, trunkH, 10]} />
        {mat('#6b4a2b')}
        {selected && <SelectionEdges />}
      </mesh>
      {/* copa: a few overlapping blobs */}
      {[
        [0, trunkH + k.crown * 0.7, 0, 1],
        [k.crown * 0.45, trunkH + k.crown * 0.45, k.crown * 0.15, 0.72],
        [-k.crown * 0.4, trunkH + k.crown * 0.5, -k.crown * 0.2, 0.75],
        [k.crown * 0.05, trunkH + k.crown * 1.15, -k.crown * 0.1, 0.65],
      ].map(([x, y, z, s], i) => (
        <mesh key={i} position={[x, y, z]}>
          <icosahedronGeometry args={[k.crown * s, 1]} />
          {mat(green)}
          {selected && <SelectionEdges />}
        </mesh>
      ))}
      {/* marca no chão: X vermelho = retirar, anel verde = manter (lê bem na planta) */}
      {t.remove
        ? [Math.PI / 4, -Math.PI / 4].map((r) => (
            <mesh key={r} position={[0, 0.02, 0]} rotation={[0, r, 0]}>
              <boxGeometry args={[0.12, 0.02, k.crown * 2]} />
              {mat('#dc2626', 0.6)}
            </mesh>
          ))
        : (
            <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[k.crown * 0.95, k.crown, 40]} />
              <meshBasicMaterial color="#16a34a" />
            </mesh>
          )}
      {!ghost && (
        <SiteLabel id={element.id} position={[0, k.height + 0.4, 0]}>
          <div
            className={`whitespace-nowrap rounded px-1 text-[10px] font-medium shadow-sm ${t.remove ? 'bg-red-50/90 text-red-700' : 'bg-green-50/90 text-green-700'}`}
          >
            {element.name} · {t.remove ? 'retirar' : 'manter'}
          </div>
        </SiteLabel>
      )}
    </group>
  )
}

export const treeModule: ElementModule = {
  type: 'tree',
  label: 'Árvore',
  package: 'terreno',
  defaultProps: { position: [0, 0], size: 'media', action: 'retirar' },
  stickyProps: ['size', 'action'],
  defaultName: (i) => `Árvore ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'tree',
    name: name ?? 'Árvore',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...treeModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? { levelId: groundLevelId(), offset: 0 },
  }),
  geometry: (el) => {
    const t = getTreeProps(el)
    const r = TREE_SIZES[t.size].trunk / 2
    const [x, z] = t.position
    return { vertices: [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]] }
  },
  quantify: (el, ctx) => {
    const t = getTreeProps(el)
    if (!t.remove) return []
    const k = TREE_SIZES[t.size]
    const line = because(
      lineFromCatalog(ctx.catalog, k.code, 1, 'preliminares', el.id, el.type),
      `${el.name}: ${k.label.toLowerCase()}, corte, destoca e remoção`,
    )
    return compactLines([line ? { ...line, primary: true } : null])
  },
  propertiesSchema: [
    {
      key: 'action',
      label: 'O que fazer',
      type: 'select',
      options: [
        { value: 'retirar', label: 'Retirar (corte e destocamento)' },
        { value: 'manter', label: 'Manter (preservar)' },
      ],
    },
    {
      key: 'size',
      label: 'Porte',
      type: 'select',
      options: (Object.keys(TREE_SIZES) as TreeSize[]).map((s) => ({ value: s, label: TREE_SIZES[s].label })),
    },
  ],
  tools: [
    {
      id: 'tree.place',
      label: 'Árvore',
      icon: 'tree',
      elementType: 'tree',
      preview: (at) => treeModule.create({ props: { ...stickyProps('tree'), position: at } }),
      onPointerDown: (event) => {
        if (!acceptDrawClick(event.snapped, 250)) return
        useEditorStore.getState().addElement(
          treeModule.create({ name: treeModule.defaultName(nextIndex('tree')), props: { ...stickyProps('tree'), position: event.snapped } }),
        )
      },
    },
  ],
  Render: memo(TreeMesh),
}
