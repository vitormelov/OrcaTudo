import { memo } from 'react'
import { Line } from '@react-three/drei'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { polygonArea, polygonPerimeter, rectangleFromCorners } from '@/geometry/polygon'
import { wallCenter, wallLength, wallYaw } from '@/geometry/wall'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, ghostMaterial, materialKey, SELECTION_COLOR, SelectionEdges } from '@/modules/shared'
import { formatNumber } from '@/utils/format'
import { chainClick, nextIndex, polygonClick } from '@/modules/drawing'
import { stickyProps } from '@/modules/sticky'
import { BarracaoModel, ContainerModel, GuaritaModel } from '@/modules/site/siteModels'
import { lookField } from '@/modules/appearance'
import { SiteLabel } from '@/modules/site/SiteLabel'
import { isQuarterTurned, quarterYaw } from '@/modules/quarterTurn'
import { closureOf, floorOf, SHED_CLOSURES, SHED_FLOORS, SHED_WALLS, shedServices, wallOf, type ShedSpec } from '@/modules/site/shed'

/*
 * Canteiro de obras: the temporary buildings (refeitório, banheiros, escritório,
 * almoxarifado — barracão de madeira or rented container), the arruamentos and the
 * locação da obra (gabarito). All sit on the ground level.
 */

const f2 = (n: number, d = 2) => n.toFixed(d).replace('.', ',')
const groundLevelId = () => useEditorStore.getState().levels.find((l) => l.index === 0)?.id ?? ''
const noRaycast = () => null

// ---------------------------------------------------------------- facilities

export const FACILITY_KINDS = {
  refeitorio: { label: 'Refeitório', width: 6, depth: 4, color: '#fcd34d' },
  banheiro: { label: 'Banheiros', width: 3, depth: 2.5, color: '#93c5fd' },
  escritorio: { label: 'Escritório', width: 4, depth: 3, color: '#c4b5fd' },
  almoxarifado: { label: 'Almoxarifado', width: 5, depth: 4, color: '#fdba74' },
  cimento: { label: 'Depósito de cimento', width: 3, depth: 3, color: '#d6d3d1' },
  guarita: { label: 'Guarita', width: 2.2, depth: 2, color: '#5eead4' },
} as const
export type FacilityKind = keyof typeof FACILITY_KINDS

/** Standard containers (outside, m) */
const CONTAINERS = {
  container20: { label: "Container 20'", width: 6.06, depth: 2.44 },
  container40: { label: "Container 40'", width: 12.19, depth: 2.44 },
} as const
type Construction = 'madeira' | keyof typeof CONTAINERS

/** Container paint by use (real containers are not pastel) */
const CONTAINER_COLORS: Record<FacilityKind, string> = {
  escritorio: '#e2e8f0',
  banheiro: '#7fb2e5',
  almoxarifado: '#a3412a',
  refeitorio: '#e8c25a',
  cimento: '#5b6b7a',
  guarita: '#e2e8f0',
}

/** Monthly rental of each container, by use and size */
const CONTAINER_CODES: Record<FacilityKind, Record<keyof typeof CONTAINERS, string>> = {
  escritorio: { container20: '01.007.001', container40: '01.007.002' },
  banheiro: { container20: '01.007.003', container40: '01.007.004' },
  almoxarifado: { container20: '01.007.005', container40: '01.007.006' },
  refeitorio: { container20: '01.007.007', container40: '01.007.008' },
  // a closed container like the almoxarifado
  cimento: { container20: '01.007.005', container40: '01.007.006' },
  // a container guarita is rented like an escritório (glazed, with A/C)
  guarita: { container20: '01.007.001', container40: '01.007.002' },
}
const CODES = {
  barracao: '01.006.001',
  sanitario: '01.006.010',
  transporteContainer: '01.007.020',
  ruaBrita: '01.008.001',
  ruaConcreto: '01.008.010',
  compactacao: '03.003.001',
}

export function getFacilityProps(el: ElementRecord) {
  const p = el.props
  const kind: FacilityKind = (p.kind as FacilityKind) in FACILITY_KINDS ? (p.kind as FacilityKind) : 'escritorio'
  const construction: Construction =
    p.construction === 'container20' || p.construction === 'container40' ? p.construction : 'madeira'
  const preset = FACILITY_KINDS[kind]
  const box = construction === 'madeira' ? null : CONTAINERS[construction]
  const width = box ? box.width : Math.max(1, Number(p.width ?? preset.width))
  const depth = box ? box.depth : Math.max(1, Number(p.depth ?? preset.depth))
  const turned = isQuarterTurned(p.rotation)
  return {
    kind,
    construction,
    container: box != null,
    position: (p.position as Vec2) ?? [0, 0],
    width,
    depth,
    turned,
    yaw: quarterYaw(p.rotation),
    /** Size along X and Z once turned */
    sx: turned ? depth : width,
    sz: turned ? width : depth,
    height: box ? 2.59 : 2.8,
    months: Math.max(1, Math.round(Number(p.months ?? 12))),
    // A container left with the use's highlight color is painted like a real one.
    color: box && (p.color == null || p.color === preset.color) ? CONTAINER_COLORS[kind] : String(p.color ?? preset.color),
    area: width * depth,
  }
}

/** Walls and floor of a barracão or guarita built on site. */
export function facilityShed(el: ElementRecord): ShedSpec {
  const m = getFacilityProps(el)
  return {
    length: m.width,
    depth: m.depth,
    height: m.height,
    use: m.kind,
    // The guarita is always glazed all around.
    closure: m.kind === 'guarita' ? 'fechado' : closureOf(el.props.closure),
    wall: wallOf(el.props.wallMaterial),
    floor: floorOf(el.props.floor),
  }
}

function FacilityMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const m = getFacilityProps(element)
  const [x, z] = m.position
  const label = m.container
    ? `${FACILITY_KINDS[m.kind].label} · ${CONTAINERS[m.construction as keyof typeof CONTAINERS].label}`
    : `${FACILITY_KINDS[m.kind].label} · ${formatNumber(m.area, 1)} m²`
  return (
    <group
      position={[x, baseY, z]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      {m.container ? (
        <>
          {/* invisible box: takes the click and the selection outline */}
          <mesh position={[0, m.height / 2, 0]}>
            <boxGeometry args={[m.sx, m.height, m.sz]} />
            <meshBasicMaterial visible={false} />
            {selected && <SelectionEdges />}
          </mesh>
          <group rotation={[0, m.yaw, 0]}>
            <ContainerModel length={m.width} depth={m.depth} height={m.height} color={m.color} use={m.kind === 'cimento' ? 'almoxarifado' : m.kind === 'guarita' ? 'escritorio' : m.kind} ghost={ghost} />
          </group>
        </>
      ) : (
        <>
          <mesh position={[0, m.height / 2, 0]}>
            <boxGeometry args={[m.sx, m.height, m.sz]} />
            <meshBasicMaterial visible={false} />
            {selected && <SelectionEdges />}
          </mesh>
          <group rotation={[0, m.yaw, 0]}>
            {m.kind === 'guarita' ? (
              <GuaritaModel shed={facilityShed(element)} color={m.color} element={element} ghost={ghost} />
            ) : (
              <BarracaoModel shed={facilityShed(element)} color={m.color} element={element} ghost={ghost} />
            )}
          </group>
        </>
      )}
      {!ghost && (
        <SiteLabel id={element.id} position={[0, m.height + (m.kind === 'guarita' && !m.container ? 0.75 : 0.4), 0]}>
          <div className="whitespace-nowrap rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-text)] shadow">
            {label}
          </div>
        </SiteLabel>
      )}
    </group>
  )
}

function placeFacility(kind: FacilityKind, construction: Construction, at: Vec2) {
  const store = useEditorStore.getState()
  const same = store.elements.filter((e) => e.type === 'facility' && e.props.kind === kind).length
  const base = FACILITY_KINDS[kind].label
  store.addElement(
    facilityModule.create({
      name: same === 0 ? base : `${base} ${same + 1}`,
      props: { kind, construction, position: at },
      placement: { levelId: groundLevelId(), offset: 0 },
    }),
  )
}

const facilityTool = (kind: FacilityKind | 'container') => ({
  id: `facility.${kind}`,
  label: kind === 'container' ? 'Container' : FACILITY_KINDS[kind].label,
  icon: `facility-${kind}`,
  elementType: 'facility',
  preview: (at: Vec2) =>
    facilityModule.create({
      props: kind === 'container' ? { kind: 'escritorio', construction: 'container20', position: at } : { kind, construction: 'madeira', position: at },
    }),
  onPointerDown: (event: { snapped: Vec2 }) => {
    if (!acceptDrawClick(event.snapped, 250)) return
    if (kind === 'container') placeFacility('escritorio', 'container20', event.snapped)
    else placeFacility(kind, 'madeira', event.snapped)
  },
})

export const facilityModule: ElementModule = {
  type: 'facility',
  label: 'Instalação do canteiro',
  package: 'terreno',
  defaultProps: {
    kind: 'escritorio',
    construction: 'madeira',
    closure: 'fechado',
    wallMaterial: 'compensado',
    floor: 'contrapiso',
    position: [0, 0],
    rotation: '0',
    months: 12,
  },
  defaultName: () => 'Instalação',
  create: ({ props, name, relations, placement }) => {
    const kind = ((props?.kind as FacilityKind) ?? 'escritorio') in FACILITY_KINDS ? ((props?.kind as FacilityKind) ?? 'escritorio') : 'escritorio'
    const preset = FACILITY_KINDS[kind]
    return {
      type: 'facility',
      name: name ?? preset.label,
      transform: { ...IDENTITY_TRANSFORM },
      props: { ...facilityModule.defaultProps, width: preset.width, depth: preset.depth, color: preset.color, ...props },
      relations: relations ?? {},
      placement: placement ?? { levelId: groundLevelId(), offset: 0 },
    }
  },
  adjustProps: (el, patch) => {
    // Another use: take its usual size and color (unless they were given too).
    const kind = patch.kind as FacilityKind | undefined
    if (!kind || kind === el.props.kind || !(kind in FACILITY_KINDS)) return patch
    const preset = FACILITY_KINDS[kind]
    return { width: preset.width, depth: preset.depth, color: preset.color, ...patch }
  },
  geometry: (el) => {
    const m = getFacilityProps(el)
    const [x, z] = m.position
    return {
      vertices: rectangleFromCorners([x - m.sx / 2, z - m.sz / 2], [x + m.sx / 2, z + m.sz / 2]),
    }
  },
  quantify: (el, ctx) => {
    const m = getFacilityProps(el)
    const name = FACILITY_KINDS[m.kind].label.toLowerCase()
    const line = (code: string, qty: number, reason: string) =>
      because(lineFromCatalog(ctx.catalog, code, qty, 'canteiro', el.id, el.type), reason)
    if (m.container) {
      const size = m.construction as keyof typeof CONTAINERS
      return compactLines([
        { ...line(CONTAINER_CODES[m.kind][size], m.months, `${name}: ${CONTAINERS[size].label} por ${m.months} meses`)!, primary: true },
        line(CODES.transporteContainer, 1, 'entrega e retirada do container com caminhão munck'),
      ])
    }
    return compactLines([
      { ...line(CODES.barracao, m.area, `${name}: ${f2(m.width)} × ${f2(m.depth)} m = ${f2(m.area)} m²`)!, primary: true },
      ...shedServices(facilityShed(el), name).map((s) => line(s.code, s.quantity, s.reason)),
      m.kind === 'banheiro' ? line(CODES.sanitario, 1, 'bacia, lavatório, chuveiro e ligações do banheiro provisório') : null,
    ])
  },
  propertiesSchema: [
    {
      key: 'kind',
      label: 'Uso',
      type: 'select',
      options: (Object.keys(FACILITY_KINDS) as FacilityKind[]).map((k) => ({ value: k, label: FACILITY_KINDS[k].label })),
    },
    {
      key: 'construction',
      label: 'Construção',
      type: 'select',
      options: [
        { value: 'madeira', label: 'Barracão construído na obra' },
        { value: 'container20', label: "Container 20' alugado (6,06 × 2,44 m)" },
        { value: 'container40', label: "Container 40' alugado (12,19 × 2,44 m)" },
      ],
    },
    {
      key: 'closure',
      label: 'Paredes',
      type: 'select',
      options: Object.entries(SHED_CLOSURES).map(([value, c]) => ({ value, label: c.label })),
      showIf: (el) => !getFacilityProps(el).container && getFacilityProps(el).kind !== 'guarita',
    },
    {
      key: 'wallMaterial',
      label: 'Material das paredes',
      type: 'select',
      options: Object.entries(SHED_WALLS).map(([value, w]) => ({ value, label: w.label })),
      showIf: (el) => !getFacilityProps(el).container && facilityShed(el).closure !== 'aberto',
    },
    {
      key: 'floor',
      label: 'Piso',
      type: 'select',
      options: Object.entries(SHED_FLOORS).map(([value, f]) => ({ value, label: f.label })),
      showIf: (el) => !getFacilityProps(el).container,
    },
    { key: 'width', label: 'Comprimento', type: 'number', unit: 'm', min: 1, max: 30, step: 0.5, showIf: (el) => !getFacilityProps(el).container },
    { key: 'depth', label: 'Largura', type: 'number', unit: 'm', min: 1, max: 20, step: 0.5, showIf: (el) => !getFacilityProps(el).container },
    { key: 'months', label: 'Meses de aluguel', type: 'number', min: 1, max: 60, step: 1, showIf: (el) => getFacilityProps(el).container },
    { key: 'color', label: 'Cor', type: 'color' },
    { ...lookField, showIf: (el) => !getFacilityProps(el).container },
  ],
  tools: [
    facilityTool('refeitorio'),
    facilityTool('banheiro'),
    facilityTool('escritorio'),
    facilityTool('almoxarifado'),
    facilityTool('cimento'),
    facilityTool('guarita'),
    facilityTool('container'),
  ],
  Render: memo(FacilityMesh),
}

// ---------------------------------------------------------------- arruamento

const PAVEMENTS = {
  brita: { label: 'Brita compactada (e = 10 cm)', color: '#a8a29e' },
  concreto: { label: 'Concreto (e = 8 cm)', color: '#d6d3d1' },
  terra: { label: 'Terra compactada', color: '#b08968' },
} as const
type Pavement = keyof typeof PAVEMENTS

export function getRoadProps(el: ElementRecord) {
  const p = el.props
  const pavement: Pavement = (p.pavement as Pavement) in PAVEMENTS ? (p.pavement as Pavement) : 'brita'
  const start = (p.start as Vec2) ?? [0, 0]
  const end = (p.end as Vec2) ?? [1, 0]
  const width = Math.max(0.5, Number(p.width ?? 3))
  const length = wallLength(start, end)
  return { start, end, width, pavement, length, area: length * width, color: String(p.color ?? PAVEMENTS[pavement].color) }
}

function RoadMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const r = getRoadProps(element)
  if (r.length < 0.01) return null
  const c = wallCenter(r.start, r.end)
  const material = <meshStandardMaterial key={materialKey(ghost)} color={r.color} roughness={1} {...ghostMaterial(ghost)} />
  return (
    <group onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
      <mesh position={[c[0], baseY + 0.025, c[2]]} rotation={[0, wallYaw(r.start, r.end), 0]}>
        <boxGeometry args={[r.width, 0.05, r.length]} />
        {material}
        {selected && <SelectionEdges />}
      </mesh>
      {/* Rounded joints, so stretches drawn in sequence read as one continuous road */}
      {[r.start, r.end].map((q, i) => (
        <mesh key={i} position={[q[0], baseY + 0.0249, q[1]]}>
          <cylinderGeometry args={[r.width / 2, r.width / 2, 0.0498, 32]} />
          {material}
        </mesh>
      ))}
    </group>
  )
}

export const roadModule: ElementModule = {
  type: 'road',
  label: 'Arruamento',
  package: 'terreno',
  defaultProps: { start: [0, 0], end: [1, 0], width: 3, pavement: 'brita' },
  stickyProps: ['width', 'pavement'],
  defaultName: (i) => `Arruamento ${i}`,
  create: ({ props, name, relations, placement }) => ({
    type: 'road',
    name: name ?? 'Arruamento',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...roadModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? { levelId: groundLevelId(), offset: 0 },
  }),
  geometry: (el) => {
    const r = getRoadProps(el)
    return { start: [r.start[0], 0, r.start[1]], end: [r.end[0], 0, r.end[1]], height: 0.05, thickness: r.width }
  },
  quantify: (el, ctx) => {
    const r = getRoadProps(el)
    const code = r.pavement === 'brita' ? CODES.ruaBrita : r.pavement === 'concreto' ? CODES.ruaConcreto : CODES.compactacao
    const line = because(
      lineFromCatalog(ctx.catalog, code, r.area, 'canteiro', el.id, el.type),
      `${f2(r.length)} m × ${f2(r.width)} m de largura = ${f2(r.area)} m²`,
    )
    return compactLines([line ? { ...line, primary: true } : null])
  },
  propertiesSchema: [
    { key: 'width', label: 'Largura', type: 'number', unit: 'm', min: 0.5, max: 10, step: 0.5 },
    {
      key: 'pavement',
      label: 'Pavimento',
      type: 'select',
      options: (Object.keys(PAVEMENTS) as Pavement[]).map((k) => ({ value: k, label: PAVEMENTS[k].label })),
    },
  ],
  tools: [
    {
      id: 'road.draw',
      label: 'Arruamento',
      icon: 'road',
      elementType: 'road',
      preview: (at, draft) => {
        const start = draft[draft.length - 1]
        return start ? roadModule.create({ props: { ...stickyProps('road'), start, end: at } }) : null
      },
      onPointerDown: (event) =>
        chainClick(event, (start, end) => {
          useEditorStore.getState().addElement(
            roadModule.create({ name: roadModule.defaultName(nextIndex('road')), props: { ...stickyProps('road'), start, end } }),
          )
        }),
    },
  ],
  Render: memo(RoadMesh),
}

// ---------------------------------------------------------------- locação (gabarito)

export function getLocacaoProps(el: ElementRecord) {
  const vertices = (el.props.vertices as Vec2[]) ?? []
  return { vertices, area: polygonArea(vertices), perimeter: polygonPerimeter(vertices) }
}

function LocacaoMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  const { vertices, area } = getLocacaoProps(element)
  if (vertices.length < 3) return null
  const y = baseY + 0.012
  const cx = vertices.reduce((a, v) => a + v[0], 0) / vertices.length
  const cz = vertices.reduce((a, v) => a + v[1], 0) / vertices.length
  // Gabarito: boards ~0,8 m above the ground on posts at each corner
  return (
    <group onClick={elementClick(element.id, onSelect, ghost)} userData={{ elementId: element.id }}>
      <Line
        points={[...vertices, vertices[0]].map((v) => [v[0], y, v[1]] as [number, number, number])}
        color={selected ? SELECTION_COLOR : '#ea580c'}
        lineWidth={selected ? 3 : 2}
        dashed={!selected}
        dashSize={0.5}
        gapSize={0.25}
        raycast={noRaycast}
      />
      {vertices.map((v, i) => {
        const b = vertices[(i + 1) % vertices.length]
        const c = wallCenter(v, b)
        return (
          <group key={i}>
            <mesh position={[v[0], baseY + 0.45, v[1]]}>
              <boxGeometry args={[0.08, 0.9, 0.08]} />
              <meshStandardMaterial key={materialKey(ghost)} color="#a16207" {...ghostMaterial(ghost)} />
            </mesh>
            <mesh position={[c[0], baseY + 0.8, c[2]]} rotation={[0, wallYaw(v, b), 0]}>
              <boxGeometry args={[0.025, 0.15, wallLength(v, b)]} />
              <meshStandardMaterial key={materialKey(ghost)} color={selected ? SELECTION_COLOR : '#ca8a04'} {...ghostMaterial(ghost)} />
            </mesh>
          </group>
        )
      })}
      {!ghost && (
        <SiteLabel id={element.id} position={[cx, y + 0.05, cz]}>
          <div className="whitespace-nowrap rounded bg-orange-600/85 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white">
            Locação da obra · {formatNumber(area, 1)} m²
          </div>
        </SiteLabel>
      )}
    </group>
  )
}

function createLocacao(vertices: Vec2[]) {
  const store = useEditorStore.getState()
  store.addElement(
    locacaoModule.create({
      name: 'Locação da obra',
      props: { vertices },
      placement: { levelId: groundLevelId(), offset: 0 },
    }),
  )
}

export const locacaoModule: ElementModule = {
  type: 'locacao',
  label: 'Locação da obra',
  package: 'terreno',
  defaultProps: { vertices: [] },
  defaultName: () => 'Locação da obra',
  create: ({ props, name, relations, placement }) => ({
    type: 'locacao',
    name: name ?? 'Locação da obra',
    transform: { ...IDENTITY_TRANSFORM },
    props: { ...locacaoModule.defaultProps, ...props },
    relations: relations ?? {},
    placement: placement ?? { levelId: groundLevelId(), offset: 0 },
  }),
  geometry: (el) => ({ vertices: getLocacaoProps(el).vertices }),
  // Billed by the "Locação da obra" rule, which uses this outline when there is one.
  quantify: () => [],
  propertiesSchema: [],
  tools: [
    {
      id: 'locacao.rect',
      label: 'Locação',
      icon: 'locacao',
      elementType: 'locacao',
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
          store.notify('Locação pequena demais')
          return
        }
        createLocacao(corners)
      },
    },
    {
      id: 'locacao.draw',
      label: 'Locação irregular',
      icon: 'locacao',
      elementType: 'locacao',
      onPointerDown: (event) => polygonClick(event, 'da locação', createLocacao),
    },
  ],
  Render: memo(LocacaoMesh),
}
