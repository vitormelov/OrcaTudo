import { isQuarterTurned, quarterYaw } from '@/modules/quarterTurn'
import { memo } from 'react'
import { Edges } from '@react-three/drei'
import type { ElementModule, ElementRenderProps } from '@/engine/types'
import { because, compactLines, lineFromCatalog } from '@/engine/quantify'
import { IDENTITY_TRANSFORM } from '@/types'
import type { ElementRecord, Vec2 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { rectangleFromCorners } from '@/geometry/polygon'
import { useElementBaseY } from '@/hooks/useElementBaseY'
import { acceptDrawClick } from '@/utils/drawGuard'
import { elementClick, ghostMaterial, materialKey, SelectionEdges } from '@/modules/shared'
import { formatNumber } from '@/utils/format'
import { stickyProps } from '@/modules/sticky'
import { spotCounts } from '@/modules/site/parking'
import { ArmacaoSet, Betoneira, CementPallet, FormasSet, Telheiro, WaterDrum } from '@/modules/site/siteModels'
import { SiteLabel } from '@/modules/site/SiteLabel'
import { floorOf, floorServices, SHED_FLOORS } from '@/modules/site/shed'
import { ShedFloorMaterial } from '@/modules/site/siteModels'

/*
 * Áreas de apoio do canteiro: baias de agregados (brita e areias), centrais de concreto,
 * de formas e de armação (telheiros com o equipamento) e o estacionamento.
 */

const f2 = (n: number, d = 2) => n.toFixed(d).replace('.', ',')
const groundLevelId = () => useEditorStore.getState().levels.find((l) => l.index === 0)?.id ?? ''
const noRaycast = () => null

export const YARD_KINDS = {
  baia: { label: 'Baia de agregado', width: 3, depth: 3 },
  central_concreto: { label: 'Central de concreto', width: 4, depth: 4 },
  central_forma: { label: 'Central de formas', width: 6, depth: 4 },
  central_armacao: { label: 'Central de armação', width: 8, depth: 4 },
  estacionamento: { label: 'Estacionamento', width: 10, depth: 5 },
} as const
export type YardKind = keyof typeof YARD_KINDS

export const AGGREGATES = {
  brita: { label: 'Brita', color: '#9ca3af' },
  areia_fina: { label: 'Areia fina', color: '#efe0b9' },
  areia_media: { label: 'Areia média', color: '#e2c68c' },
  areia_grossa: { label: 'Areia grossa', color: '#c6a46a' },
} as const
type Aggregate = keyof typeof AGGREGATES

const PAVEMENTS = {
  brita: { label: 'Brita compactada (e = 10 cm)', code: '01.008.001', color: '#a8a29e' },
  concreto: { label: 'Concreto (e = 8 cm)', code: '01.008.010', color: '#d6d3d1' },
  terra: { label: 'Terra compactada', code: '03.003.001', color: '#b08d64' },
} as const
type Pavement = keyof typeof PAVEMENTS

const CODES = {
  baia: '01.009.001',
  telheiro: '01.009.010',
  betoneira: '01.009.020',
  serra: '01.009.030',
  bancada: '01.009.031',
  dobra: '01.009.040',
  coberturaEstac: '01.009.050',
}

/** Room each betoneira takes along the central */
const MIXER_SPACE = 1.7
const MAX_MIXERS = 10
const mixersOf = (v: unknown) => Math.min(MAX_MIXERS, Math.max(1, Math.round(Number(v ?? 1)) || 1))
/** Length of a central de concreto that fits its betoneiras side by side. */
const lengthForMixers = (n: number) => Math.max(YARD_KINDS.central_concreto.width, Math.ceil((n * MIXER_SPACE + 0.4) * 2) / 2)

export function getYardProps(el: ElementRecord) {
  const p = el.props
  const kind: YardKind = (p.kind as YardKind) in YARD_KINDS ? (p.kind as YardKind) : 'baia'
  const preset = YARD_KINDS[kind]
  const material: Aggregate = (p.material as Aggregate) in AGGREGATES ? (p.material as Aggregate) : 'areia_media'
  const pavement: Pavement = (p.pavement as Pavement) in PAVEMENTS ? (p.pavement as Pavement) : 'brita'
  const width = Math.max(1, Number(p.width ?? preset.width))
  const depth = Math.max(1, Number(p.depth ?? preset.depth))
  const turned = isQuarterTurned(p.rotation)
  return {
    kind,
    material,
    pavement,
    floor: floorOf(p.floor),
    covered: p.covered === 'sim',
    position: (p.position as Vec2) ?? [0, 0],
    width,
    depth,
    turned,
    yaw: quarterYaw(p.rotation),
    sx: turned ? depth : width,
    sz: turned ? width : depth,
    months: Math.max(1, Math.round(Number(p.months ?? 12))),
    mixers: mixersOf(p.mixers),
    area: width * depth,
  }
}

export function yardLabel(el: ElementRecord) {
  const m = getYardProps(el)
  if (m.kind === 'baia') return `Baia de ${AGGREGATES[m.material].label.toLowerCase()}`
  if (m.kind === 'estacionamento') {
    // Vagas placed inside it
    const [x, z] = m.position
    const inside = (p: Vec2) => Math.abs(p[0] - x) <= m.sx / 2 && Math.abs(p[1] - z) <= m.sz / 2
    const n = spotCounts(useEditorStore.getState().elements, inside)
    const parts = [
      n.carro && `${n.carro} carro${n.carro > 1 ? 's' : ''}`,
      n.moto && `${n.moto} moto${n.moto > 1 ? 's' : ''}`,
      n.bicicleta && `${n.bicicleta} bicicleta${n.bicicleta > 1 ? 's' : ''}`,
    ].filter(Boolean)
    return `Estacionamento${m.covered ? ' coberto' : ''}${parts.length ? ' · ' + parts.join(', ') : ''}`
  }
  if (m.kind === 'central_concreto' && m.mixers > 1) return `${YARD_KINDS[m.kind].label} · ${m.mixers} betoneiras`
  return YARD_KINDS[m.kind].label
}

const WOOD = '#a47c4a'
const SLAB = '#cbd5e1'

function YardMesh({ element, selected, ghost, onSelect }: ElementRenderProps) {
  const baseY = useElementBaseY(element)
  // the estacionamento's label counts the vagas inside it
  useEditorStore((s) => (element.props.kind === 'estacionamento' ? s.elements.filter((e) => e.type === 'parkingSpot').length + ':' + s.elements.filter((e) => e.type === 'parkingSpot').map((e) => String(e.props.position) + e.props.kind).join() : ''))
  const m = getYardProps(element)
  const [x, z] = m.position
  const w = m.width
  const d = m.depth
  const mat = (color: string, extra?: object) => (
    <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={0.9} {...extra} {...ghostMaterial(ghost)} />
  )
  const central = m.kind.startsWith('central_')
  const roofH = 3
  let top = 0.1
  return (
    <group
      position={[x, baseY, z]}
      rotation={[0, m.yaw, 0]}
      onClick={elementClick(element.id, onSelect, ghost)}
      userData={{ elementId: element.id }}
    >
      {/* piso */}
      <mesh position={[0, 0.04, 0]}>
        <boxGeometry args={[w, 0.08, d]} />
        {central ? <ShedFloorMaterial floor={m.floor} ghost={ghost} /> : mat(m.kind === 'estacionamento' ? PAVEMENTS[m.pavement].color : SLAB)}
        {!ghost && <Edges color="#64748b" />}
        {selected && <SelectionEdges />}
      </mesh>

      {m.kind === 'baia' &&
        (() => {
          top = 1.1
          const r = Math.min(w, d) * 0.4
          return (
            <>
              {/* three low walls of planks, open at the front for the loader */}
              <mesh position={[0, 0.58, -d / 2 + 0.03]} raycast={noRaycast}>
                <boxGeometry args={[w, 1, 0.06]} />
                {mat(WOOD)}
              </mesh>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[(s * (w - 0.06)) / 2, 0.58, 0]} raycast={noRaycast}>
                  <boxGeometry args={[0.06, 1, d]} />
                  {mat(WOOD)}
                </mesh>
              ))}
              <mesh position={[0, 0.08 + 0.45, -d * 0.08]} raycast={noRaycast}>
                <coneGeometry args={[r, 0.9, 28]} />
                {mat(AGGREGATES[m.material].color, { flatShading: true })}
              </mesh>
            </>
          )
        })()}

      {central &&
        (() => {
          top = roofH + 0.8
          return (
            <>
              <Telheiro w={w} d={d} height={roofH} ghost={ghost} />
              {m.kind === 'central_concreto' && (
                <group position={[0, 0.08, 0]}>
                  {Array.from({ length: m.mixers }, (_, i) => (
                    <group key={i} position={[(i - (m.mixers - 1) / 2) * Math.min(2, (w - 0.4) / m.mixers), 0, 0]}>
                      <Betoneira ghost={ghost} />
                    </group>
                  ))}
                  <group position={[-w / 2 + 0.85, 0, d / 2 - 0.75]}>
                    <CementPallet ghost={ghost} />
                  </group>
                  <group position={[w / 2 - 0.5, 0, -d / 2 + 0.5]}>
                    <WaterDrum ghost={ghost} />
                  </group>
                </group>
              )}
              {m.kind === 'central_forma' && (
                <group position={[0, 0.08, 0]}>
                  <FormasSet w={w} d={d} ghost={ghost} />
                </group>
              )}
              {m.kind === 'central_armacao' && (
                <group position={[0, 0.08, 0]}>
                  <ArmacaoSet w={w} d={d} ghost={ghost} />
                </group>
              )}
            </>
          )
        })()}

      {m.kind === 'estacionamento' &&
        m.covered &&
        (() => {
          top = 2.8
          // posts every ~5 m along the length, on both long sides
          const n = Math.max(1, Math.ceil(w / 5))
          const xs = Array.from({ length: n + 1 }, (_, i) => -w / 2 + 0.1 + ((w - 0.2) * i) / n)
          return (
            <>
              {xs.flatMap((px) =>
                [-1, 1].map((s) => (
                  <mesh key={`${px}-${s}`} position={[px, 1.4, (s * (d - 0.2)) / 2]} raycast={noRaycast}>
                    <boxGeometry args={[0.12, 2.8, 0.12]} />
                    {mat(WOOD)}
                  </mesh>
                )),
              )}
              <mesh position={[0, 2.83, 0]} raycast={noRaycast}>
                <boxGeometry args={[w + 0.3, 0.05, d + 0.3]} />
                <meshStandardMaterial color="#b6c2cf" metalness={0.6} roughness={0.4} transparent opacity={ghost ? 0.1 : 0.4} depthWrite={false} />
              </mesh>
            </>
          )
        })()}

      {!ghost && (
        <SiteLabel id={element.id} position={[0, top + 0.3, 0]}>
          <div className="whitespace-nowrap rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-text)] shadow">
            {yardLabel(element)} · {formatNumber(m.area, 1)} m²
          </div>
        </SiteLabel>
      )}
    </group>
  )
}

function placeYard(kind: YardKind, at: Vec2, size?: { width: number; depth: number }) {
  const store = useEditorStore.getState()
  const same = store.elements.filter((e) => e.type === 'yard' && e.props.kind === kind).length
  const base = YARD_KINDS[kind].label
  store.addElement(
    yardModule.create({
      name: same === 0 ? base : `${base} ${same + 1}`,
      props: { ...stickyProps('yard'), kind, position: at, ...size },
      placement: { levelId: groundLevelId(), offset: 0 },
    }),
  )
}

const yardTool = (kind: YardKind, label: string) => ({
  id: `yard.${kind}`,
  label,
  icon: `yard-${kind}`,
  elementType: 'yard',
  preview: (at: Vec2) => yardModule.create({ props: { ...stickyProps('yard'), kind, position: at }, placement: { levelId: groundLevelId(), offset: 0 } }),
  onPointerDown: (event: { snapped: Vec2 }) => {
    if (!acceptDrawClick(event.snapped, 250)) return
    placeYard(kind, event.snapped)
  },
})

const isKind = (...kinds: YardKind[]) => (el: ElementRecord) => kinds.includes(getYardProps(el).kind)

export const yardModule: ElementModule = {
  type: 'yard',
  label: 'Área de apoio do canteiro',
  package: 'terreno',
  defaultProps: { kind: 'baia', material: 'areia_media', position: [0, 0], rotation: '0', months: 12, pavement: 'brita', covered: 'nao', floor: 'contrapiso', mixers: 1 },
  stickyProps: ['material', 'months', 'pavement', 'covered', 'floor', 'mixers'],
  defaultName: () => 'Área de apoio',
  create: ({ props, name, relations, placement }) => {
    const kind: YardKind = (props?.kind as YardKind) in YARD_KINDS ? (props?.kind as YardKind) : 'baia'
    const preset = YARD_KINDS[kind]
    return {
      type: 'yard',
      name: name ?? preset.label,
      transform: { ...IDENTITY_TRANSFORM },
      props: { ...yardModule.defaultProps, width: kind === 'central_concreto' ? lengthForMixers(mixersOf(props?.mixers)) : preset.width, depth: preset.depth, ...props },
      relations: relations ?? {},
      placement: placement ?? { levelId: groundLevelId(), offset: 0 },
    }
  },
  adjustProps: (el, patch) => {
    const kind = patch.kind as YardKind | undefined
    const m = getYardProps(el)
    if (!kind || kind === el.props.kind || !(kind in YARD_KINDS)) {
      if (patch.mixers == null || m.kind !== 'central_concreto') return patch
      // The telheiro follows the number of betoneiras, unless a longer one was chosen.
      const fit = lengthForMixers(mixersOf(patch.mixers))
      return { width: m.width === lengthForMixers(m.mixers) ? fit : Math.max(m.width, fit), ...patch }
    }
    return { width: kind === 'central_concreto' ? lengthForMixers(m.mixers) : YARD_KINDS[kind].width, depth: YARD_KINDS[kind].depth, ...patch }
  },
  geometry: (el) => {
    const m = getYardProps(el)
    const [x, z] = m.position
    return { vertices: rectangleFromCorners([x - m.sx / 2, z - m.sz / 2], [x + m.sx / 2, z + m.sz / 2]) }
  },
  quantify: (el, ctx) => {
    const m = getYardProps(el)
    const name = (m.kind === 'central_concreto' ? YARD_KINDS[m.kind].label : yardLabel(el)).toLowerCase()
    const line = (code: string, qty: number, reason: string) =>
      because(lineFromCatalog(ctx.catalog, code, qty, 'canteiro', el.id, el.type), reason)
    const floor = floorServices(m.floor, m.area, name).map((s) => line(s.code, s.quantity, s.reason))
    const size = `${f2(m.width)} × ${f2(m.depth)} m = ${f2(m.area)} m²`
    switch (m.kind) {
      case 'baia':
        return compactLines([{ ...line(CODES.baia, m.area, `${name}: ${size}`)!, primary: true }])
      case 'estacionamento':
        return compactLines([
          { ...line(PAVEMENTS[m.pavement].code, m.area, `estacionamento: ${size}`)!, primary: true },
          m.covered ? line(CODES.coberturaEstac, m.area, `cobertura do estacionamento: ${size}`) : null,
        ])
      case 'central_concreto':
        return compactLines([
          { ...line(CODES.telheiro, m.area, `${name}: telheiro ${size}`)!, primary: true },
          ...floor,
          line(CODES.betoneira, m.mixers * m.months, `${m.mixers} betoneira${m.mixers > 1 ? 's' : ''} 400 l × ${m.months} meses`),
        ])
      case 'central_forma':
        return compactLines([
          { ...line(CODES.telheiro, m.area, `${name}: telheiro ${size}`)!, primary: true },
          ...floor,
          line(CODES.bancada, 1, 'bancada de carpintaria'),
          line(CODES.serra, m.months, `serra circular de bancada por ${m.months} meses`),
        ])
      case 'central_armacao':
        return compactLines([
          { ...line(CODES.telheiro, m.area, `${name}: telheiro ${size}`)!, primary: true },
          ...floor,
          line(CODES.bancada, 1, 'bancada de corte e dobra'),
          line(CODES.dobra, m.months, `policorte e dobradeira de vergalhões por ${m.months} meses`),
        ])
    }
  },
  propertiesSchema: [
    {
      key: 'kind',
      label: 'Tipo',
      type: 'select',
      options: (Object.keys(YARD_KINDS) as YardKind[]).map((k) => ({ value: k, label: YARD_KINDS[k].label })),
    },
    {
      key: 'material',
      label: 'Material recebido',
      type: 'select',
      options: (Object.keys(AGGREGATES) as Aggregate[]).map((k) => ({ value: k, label: AGGREGATES[k].label })),
      showIf: isKind('baia'),
    },
    {
      key: 'covered',
      label: 'Cobertura',
      type: 'select',
      options: [
        { value: 'nao', label: 'Descoberto' },
        { value: 'sim', label: 'Coberto (madeira e telha metálica)' },
      ],
      showIf: isKind('estacionamento'),
    },
    {
      key: 'pavement',
      label: 'Piso',
      type: 'select',
      options: (Object.keys(PAVEMENTS) as Pavement[]).map((k) => ({ value: k, label: PAVEMENTS[k].label })),
      showIf: isKind('estacionamento'),
    },
    {
      key: 'floor',
      label: 'Piso',
      type: 'select',
      options: Object.entries(SHED_FLOORS).map(([value, f]) => ({ value, label: f.label })),
      showIf: isKind('central_concreto', 'central_forma', 'central_armacao'),
    },
    {
      key: 'mixers',
      label: 'Quantidade de betoneiras',
      type: 'number',
      min: 1,
      max: MAX_MIXERS,
      step: 1,
      showIf: isKind('central_concreto'),
    },
    { key: 'width', label: 'Comprimento', type: 'number', unit: 'm', min: 1, max: 100, step: 0.5 },
    { key: 'depth', label: 'Largura', type: 'number', unit: 'm', min: 1, max: 20, step: 0.5 },
    {
      key: 'months',
      label: 'Meses de aluguel do equipamento',
      type: 'number',
      min: 1,
      max: 60,
      step: 1,
      showIf: isKind('central_concreto', 'central_forma', 'central_armacao'),
    },
  ],
  tools: [
    yardTool('baia', 'Baia de agregado'),
    yardTool('central_concreto', 'Central de concreto'),
    yardTool('central_forma', 'Central de formas'),
    yardTool('central_armacao', 'Central de armação'),
    {
      id: 'yard.estacionamento',
      label: 'Estacionamento',
      icon: 'yard-estacionamento',
      elementType: 'yard',
      onPointerDown: (event) => {
        if (!acceptDrawClick(event.snapped, 150)) return
        const store = useEditorStore.getState()
        const first = store.draftVertices[0]
        if (!first) {
          store.setDraftVertices([event.snapped])
          return
        }
        store.setDraftVertices([])
        const b = event.snapped
        // only clears float noise (4.7199999 → 4.72): the snapped corners must stay exact
        const cm = (n: number) => Math.round(n * 1e6) / 1e6
        const w = cm(Math.abs(b[0] - first[0]))
        const d = cm(Math.abs(b[1] - first[1]))
        if (w < 1 || d < 1) {
          store.notify('Estacionamento pequeno demais')
          return
        }
        placeYard('estacionamento', [cm((first[0] + b[0]) / 2), cm((first[1] + b[1]) / 2)], { width: w, depth: d })
      },
    },
  ],
  Render: memo(YardMesh),
}
