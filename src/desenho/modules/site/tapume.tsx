import { memo } from 'react'
import { Line } from '@react-three/drei'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { pointInPolygon } from '@/geometry/polygon'
import { wallCenter, wallLength, wallYaw } from '@/geometry/wall'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, SelectionEdges } from '@/modules/shared'
import { SurfaceMaterial, lookField, type SurfaceKind } from '@/modules/appearance'
import { formatNumber } from '@/utils/format'
import { chainClick, nextIndex } from '@/modules/drawing'
import { stickyProps } from '@/modules/sticky'
import { getSiteProps } from '@/modules/site'

/*
 * Tapume: drawn on its own, stretch by stretch like the arruamento (a polyline whose
 * ends move together), anywhere — on the lot line, around just part of the lot, closing
 * a work front. Portões and portas sit on a stretch and open a gap in it.
 */

export const TAPUME_MATERIALS = {
  compensado: { label: 'Chapa compensada 12 mm', code: '01.002.001', color: '#c9a66b', top: '#8a6a3b', surface: 'compensado' as SurfaceKind },
  metalico: { label: 'Telha metálica trapezoidal', code: '01.002.002', color: '#cbd5e1', top: '#64748b', surface: 'telha_metalica' as SurfaceKind },
} as const
export type TapumeMaterial = keyof typeof TAPUME_MATERIALS

const groundLevelId = () => useEditorStore.getState().levels.find((l) => l.index === 0)?.id ?? ''
const f2 = (n: number) => formatNumber(n)

export function getTapumeProps(el: ElementRecord) {
  const p = el.props
  const material: TapumeMaterial = (p.material as TapumeMaterial) in TAPUME_MATERIALS ? (p.material as TapumeMaterial) : 'compensado'
  const start = (p.start as Vec2) ?? [0, 0]
  const end = (p.end as Vec2) ?? [1, 0]
  return { start, end, height: Math.max(1, Number(p.height ?? 2.2)), material, length: wallLength(start, end) }
}

/** Portões and portas placed on this stretch, kept inside it. */
export function tapumeOpenings(tapume: ElementRecord, elements: ElementRecord[]) {
  return elements
    .filter((e) => e.type === 'tapumeOpening' && e.relations.hostId === tapume.id)
    .map((e) => openingOnTapume(e, tapume))
    .filter((o): o is NonNullable<typeof o> => !!o)
}

/** Where an opening really is along its stretch. Null if the stretch is too short. */
export function openingOnTapume(el: ElementRecord, tapume: ElementRecord) {
  const t = getTapumeProps(tapume)
  if (t.length < 0.1) return null
  const kind: 'portao' | 'porta' = el.props.kind === 'porta' ? 'porta' : 'portao'
  const want = Math.max(0.6, Number(el.props.width ?? (kind === 'porta' ? 1 : 4)))
  const width = Math.min(want, t.length)
  const at = Math.min(Math.max(Number(el.props.at ?? 0), width / 2), t.length - width / 2)
  return { kind, width, at, from: at - width / 2, to: at + width / 2, a: t.start, b: t.end, length: t.length, height: t.height }
}

export function tapumeMeasures(el: ElementRecord, elements: ElementRecord[] = useEditorStore.getState().elements) {
  const t = getTapumeProps(el)
  const openings = tapumeOpenings(el, elements)
  const openingsLength = openings.reduce((a, o) => a + o.width, 0)
  const net = Math.max(0, t.length - openingsLength)
  return { ...t, openings: openings.length, openingsLength, net, area: net * t.height }
}

const pointAt = (a: Vec2, b: Vec2, len: number, d: number): Vec2 => [
  a[0] + ((b[0] - a[0]) * d) / len,
  a[1] + ((b[1] - a[1]) * d) / len,
]

function TapumeMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const elements = useEditorStore((s) => s.elements)
  const t = getTapumeProps(element)
  if (t.length < 0.02) return null
  const look = TAPUME_MATERIALS[t.material]
  // Solid pieces between the portões/portas.
  const gaps = tapumeOpenings(element, elements).sort((x, y) => x.from - y.from)
  const pieces: [number, number][] = []
  let from = 0
  for (const g of gaps) {
    if (g.from > from + 0.01) pieces.push([from, g.from])
    from = Math.max(from, g.to)
  }
  if (t.length > from + 0.01) pieces.push([from, t.length])
  const yaw = wallYaw(t.start, t.end)
  return (
    <group onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
      {pieces.map(([d0, d1]) => {
        const c = wallCenter(pointAt(t.start, t.end, t.length, d0), pointAt(t.start, t.end, t.length, d1))
        return (
          <mesh key={d0} position={[c[0], baseY + t.height / 2, c[2]]} rotation={[0, yaw, 0]}>
            <boxGeometry args={[0.04, t.height, d1 - d0]} />
            <SurfaceMaterial
              kind={look.surface}
              element={element}
              color={look.color}
              ghost={ghost}
              roughness={t.material === 'metalico' ? 0.45 : 0.9}
              metalness={t.material === 'metalico' ? 0.35 : 0}
            />
            {selected && <SelectionEdges />}
          </mesh>
        )
      })}
      {/* Top line: a thin panel is barely visible from above, this is how it reads in plan */}
      {!ghost &&
        pieces.map(([d0, d1]) => (
          <Line
            key={`l${d0}`}
            points={[pointAt(t.start, t.end, t.length, d0), pointAt(t.start, t.end, t.length, d1)].map(
              (q) => [q[0], baseY + t.height + 0.01, q[1]] as [number, number, number],
            )}
            color={selected ? '#2563eb' : look.top}
            lineWidth={selected ? 4 : 3}
            raycast={() => null}
          />
        ))}
    </group>
  )
}

function addTapume(start: Vec2, end: Vec2, extra: Record<string, unknown> = {}) {
  return tapumeModule.create({
    name: tapumeModule.defaultName(nextIndex('tapume')),
    props: { ...stickyProps('tapume'), ...extra, start, end },
  })
}

/** One click inside a terreno: tapume all around it. */
function tapumeAroundSite(p: Vec2) {
  const store = useEditorStore.getState()
  const site = store.elements.find((e) => e.type === 'site' && pointInPolygon(p, getSiteProps(e).vertices))
  if (!site) {
    store.notify('Clique dentro de um terreno para cercá-lo de tapume')
    return
  }
  const v = getSiteProps(site).vertices
  const first = nextIndex('tapume')
  const els = v.map((a, i) =>
    tapumeModule.create({
      name: tapumeModule.defaultName(first + i),
      props: { ...stickyProps('tapume'), start: a, end: v[(i + 1) % v.length] },
    }),
  )
  store.addElements(els)
  store.notify(`Tapume em volta de ${site.name}: ${els.length} trechos. Apague os trechos que não precisam (ex.: muro do vizinho).`)
}

export const tapumeModule: ElementModule = {
  type: 'tapume',
  label: 'Tapume',
  package: 'terreno',
  defaultProps: { start: [0, 0], end: [1, 0], height: 2.2, material: 'compensado' },
  stickyProps: ['height', 'material'],
  defaultName: (i) => `Tapume ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'tapume',
    name: name ?? 'Tapume',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...tapumeModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? { levelId: groundLevelId(), offset: 0 },
  }),
  geometry: (el) => {
    const t = getTapumeProps(el)
    return { start: [t.start[0], 0, t.start[1]], end: [t.end[0], 0, t.end[1]], height: t.height, thickness: 0.04 }
  },
  quantify: (el, ctx) => {
    const m = tapumeMeasures(el, ctx.elements)
    const reason =
      m.openings > 0
        ? `${f2(m.length)} m − ${f2(m.openingsLength)} m de portões/portas = ${f2(m.net)} m × ${f2(m.height)} m de altura`
        : `${f2(m.length)} m × ${f2(m.height)} m de altura`
    const line = because(lineFromCatalog(ctx.catalog, TAPUME_MATERIALS[m.material].code, m.area, 'preliminares', el.id, el.type), reason)
    return compactLines([line ? { ...line, primary: true } : null])
  },
  propertiesSchema: [
    {
      key: 'material',
      label: 'Material',
      type: 'select',
      options: (Object.keys(TAPUME_MATERIALS) as TapumeMaterial[]).map((k) => ({ value: k, label: TAPUME_MATERIALS[k].label })),
    },
    { key: 'height', label: 'Altura', type: 'number', unit: 'm', min: 1.8, max: 3.5, step: 0.1 },
    lookField,
  ],
  tools: [
    {
      id: 'tapume.draw',
      label: 'Tapume',
      icon: 'tapume',
      elementType: 'tapume',
      preview: (at, draft) => {
        const start = draft[draft.length - 1]
        return start ? tapumeModule.create({ props: { ...stickyProps('tapume'), start, end: at } }) : null
      },
      onPointerDown: (event) => chainClick(event, (start, end) => useEditorStore.getState().addElement(addTapume(start, end))),
    },
    {
      id: 'tapume.contorno',
      label: 'Tapume no contorno do terreno',
      icon: 'tapume-contorno',
      elementType: 'tapume',
      onPointerDown: (event) => {
        if (!acceptDrawClick(event.snapped, 250)) return
        tapumeAroundSite(event.snapped)
      },
    },
  ],
  Render: memo(TapumeMesh),
}
