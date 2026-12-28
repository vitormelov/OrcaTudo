import * as THREE from 'three'
import type { ElementRecord } from '@/types'
import { BASE, EXISTING_COLOR, isExisting, type ElementPart } from '@/engine/existing'
import { ghostMaterial, materialKey, SelectionEdges } from '@/modules/shared'
import { triplanar } from '@/modules/appearance'
import type { TrimKind } from '@/geometry/wallBands'

/*
 * Revestimentos (finish layers) shared by columns and walls, chosen face by face:
 * `finishes` applies to every face; `faceFinishes[face]` overrides one face.
 */

/** Finish layers a column can get, in the order they are applied */
// thickness: real (m); color null = uses the column's "cor do acabamento"
export const COLUMN_FINISHES = [
  { id: 'reboco', label: 'Chapisco + reboco', thickness: 0.025, color: '#d6ccb9' },
  { id: 'gesso', label: 'Reboco de gesso', thickness: 0.01, color: '#f3f1ec' },
  { id: 'pintura', label: 'Massa + pintura', thickness: 0.003, color: null },
  { id: 'textura', label: 'Textura', thickness: 0.003, color: null },
  { id: 'ceramica', label: 'Cerâmica', thickness: 0.012, color: null },
  { id: 'porcelanato', label: 'Porcelanato', thickness: 0.015, color: null },
] as const
export type ColumnFinish = (typeof COLUMN_FINISHES)[number]['id']
export type FinishDef = (typeof COLUMN_FINISHES)[number]

export const DEFAULT_FINISH_COLOR = '#e9e3d6'
/** Color a layer is drawn with (also used by the panel's legend) */
export function finishColor(f: FinishDef, columnFinishColor: string) {
  return f.color ?? columnFinishColor
}
/** Older projects had chapisco/massa as separate layers: fold them into the merged ones */
export function normalizeFinishes(raw: unknown): ColumnFinish[] {
  if (!Array.isArray(raw)) return []
  const map: Record<string, ColumnFinish> = { chapisco: 'reboco', massa: 'pintura' }
  const ids = new Set(raw.map((r) => map[String(r)] ?? String(r)))
  return COLUMN_FINISHES.map((f) => f.id).filter((id) => ids.has(id))
}

/** Layers that take the "cor do acabamento" */
export const COLORED_FINISHES: ColumnFinish[] = ['pintura', 'textura', 'ceramica', 'porcelanato']

/** Quick combinations offered in the panel */
export const FINISH_PRESETS: { label: string; layers: ColumnFinish[] }[] = [
  { label: 'Aparente', layers: [] },
  { label: 'Reboco + pintura', layers: ['reboco', 'pintura'] },
  { label: 'Gesso + pintura', layers: ['gesso', 'pintura'] },
  { label: 'Pintura no concreto', layers: ['pintura'] },
  { label: 'Textura no concreto', layers: ['textura'] },
  { label: 'Cerâmica', layers: ['reboco', 'ceramica'] },
  { label: 'Porcelanato', layers: ['reboco', 'porcelanato'] },
]


// Thin layers are exaggerated a bit so they can be seen in 3D.
export const MIN_VISUAL_THICKNESS = 0.008
export const TILE = 0.6

// --- procedural textures (cached per kind, cloned per mesh for the repeat) ---
const textureCache = new Map<string, THREE.CanvasTexture>()
function seeded(seed: number) {
  let x = seed
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646
}
export type FinishTexture = 'textura' | 'ceramica' | 'porcelanato' | 'pastilha' | 'madeira' | 'brita'
export function baseTexture(kind: FinishTexture) {
  const hit = textureCache.get(kind)
  if (hit) return hit
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const g = canvas.getContext('2d')!
  const rnd = seeded(kind.length * 977)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, size, size)
  if (kind === 'ceramica') {
    // one plain glazed tile: a soft sheen + grout on the edges
    const sheen = g.createLinearGradient(0, 0, size, size)
    sheen.addColorStop(0, 'rgba(0,0,0,0)')
    sheen.addColorStop(1, 'rgba(0,0,0,0.07)')
    g.fillStyle = sheen
    g.fillRect(0, 0, size, size)
    g.fillStyle = '#a5a19a'
    g.fillRect(0, 0, size, 5)
    g.fillRect(0, 0, 5, size)
  } else if (kind === 'madeira') {
    // four boards with staggered ends and a light grain
    const n = 4
    const s = size / n
    for (let i = 0; i < n; i++) {
      const v = Math.floor(205 + rnd() * 45)
      g.fillStyle = `rgb(${v},${v},${v})`
      g.fillRect(0, i * s, size, s)
      g.strokeStyle = 'rgba(0,0,0,0.09)'
      for (let k = 0; k < 7; k++) {
        const y = i * s + rnd() * s
        g.lineWidth = 0.6 + rnd() * 1.4
        g.beginPath()
        g.moveTo(0, y)
        g.bezierCurveTo(size / 3, y + rnd() * 6 - 3, (2 * size) / 3, y + rnd() * 6 - 3, size, y)
        g.stroke()
      }
      g.fillStyle = 'rgba(0,0,0,0.4)'
      g.fillRect(0, i * s, size, 1.5)
      g.fillRect(((i * 0.37) % 1) * size, i * s, 1.5, s)
    }
  } else if (kind === 'brita') {
    g.fillStyle = '#6d6a64'
    g.fillRect(0, 0, size, size)
    for (let i = 0; i < 420; i++) {
      const v = Math.floor(120 + rnd() * 120)
      g.fillStyle = `rgb(${v},${v},${v})`
      g.beginPath()
      g.ellipse(rnd() * size, rnd() * size, 5 + rnd() * 7, 4 + rnd() * 5, rnd() * 3, 0, Math.PI * 2)
      g.fill()
    }
  } else if (kind === 'pastilha') {
    // 4 × 4 small tiles, each in its own tone
    const n = 4
    const s = size / n
    g.fillStyle = '#d9d5cd'
    g.fillRect(0, 0, size, size)
    for (let i = 0; i < n * n; i++) {
      const v = Math.floor(165 + rnd() * 90)
      g.fillStyle = `rgb(${v},${v},${v})`
      g.fillRect((i % n) * s + 4, Math.floor(i / n) * s + 4, s - 8, s - 8)
    }
  } else if (kind === 'porcelanato') {
    // one 60x60 tile: faint veins + grout on the edges
    g.strokeStyle = 'rgba(0,0,0,0.06)'
    for (let i = 0; i < 6; i++) {
      g.beginPath()
      g.moveTo(rnd() * size, 0)
      g.bezierCurveTo(rnd() * size, size / 3, rnd() * size, (2 * size) / 3, rnd() * size, size)
      g.lineWidth = 1 + rnd() * 2
      g.stroke()
    }
    g.fillStyle = '#8a857c'
    g.fillRect(0, 0, size, 4)
    g.fillRect(0, 0, 4, size)
  } else {
    for (let i = 0; i < 5000; i++) {
      const v = Math.floor(rnd() * 120 + 150)
      g.fillStyle = `rgba(${v},${v},${v},0.35)`
      const r = 1 + rnd() * 1.5
      g.beginPath()
      g.arc(rnd() * size, rnd() * size, r, 0, Math.PI * 2)
      g.fill()
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  textureCache.set(kind, tex)
  return tex
}


/** Services of each finish option (some options bundle more than one service) */
export const FINISH_SERVICES: Record<
  ColumnFinish,
  (layers: ColumnFinish[], smoothBase?: boolean) => { code: string; what: string }[]
> = {
  reboco: () => [
    { code: '04.020.001', what: 'chapisco' },
    { code: '04.020.010', what: 'reboco' },
  ],
  gesso: () => [{ code: '04.020.020', what: 'reboco de gesso' }],
  // Over plaster: PVA; straight on concrete: acrylic with sealer
  // (drywall / gypsum block are already a smooth base: wall paint, no concrete sealer)
  pintura: (layers, smoothBase) => [
    { code: '09.002.001', what: 'massa corrida' },
    { code: '09.002.010', what: 'lixamento da massa' },
    {
      code: smoothBase || layers.includes('reboco') || layers.includes('gesso') ? '09.001.001' : '09.001.020',
      what: 'pintura',
    },
  ],
  textura: () => [{ code: '09.004.001', what: 'textura' }],
  ceramica: () => [{ code: '04.030.002', what: 'cerâmica' }],
  porcelanato: () => [{ code: '04.030.001', what: 'porcelanato' }],
}


/** Layers of one face: its own choice, or the ones for every face. */
export function faceLayers(el: ElementRecord, face: string, all: ColumnFinish[]): ColumnFinish[] {
  const own = (el.props.faceFinishes as Record<string, unknown> | undefined)?.[face]
  return own === undefined ? all : normalizeFinishes(own)
}

/** Faces that have their own layers (not the "todas" ones). */
export function facesWithOwnLayers(el: ElementRecord): string[] {
  const ff = el.props.faceFinishes as Record<string, unknown> | undefined
  return ff ? Object.keys(ff).filter((k) => ff[k] !== undefined) : []
}

/** Color of a finish: gray when it is already there. */
export const partColor = (el: ElementRecord, part: string, color: string) => (isExisting(el, part) ? EXISTING_COLOR : color)

/** Parts of a piece finished the same way all around: itself and each layer. */
export function pieceParts(label: string, faces: { layers: ColumnFinish[] }[]): ElementPart[] {
  return [
    { id: BASE, label, body: true },
    ...COLUMN_FINISHES.filter((f) => faces.some((x) => x.layers.includes(f.id))).map((f) => ({ id: f.id as string, label: f.label })),
  ]
}

export interface FaceFinish {
  /** e.g. "face 1" */
  label: string
  area: number
  layers: ColumnFinish[]
  /** Layers already there: they count as the base of the others, not in the budget */
  done?: (layer: ColumnFinish) => boolean
}

/**
 * Budget services of the finishes, face by face, added up per service. The reason tells the
 * area of each face that takes it.
 */
export function finishServiceTotals(faces: FaceFinish[], smoothBase = false) {
  const acc = new Map<string, { code: string; qty: number; what: string; parts: string[] }>()
  for (const face of faces) {
    if (face.area <= 0) continue
    for (const layer of COLUMN_FINISHES) {
      if (!face.layers.includes(layer.id) || face.done?.(layer.id)) continue
      for (const svc of FINISH_SERVICES[layer.id](face.layers, smoothBase)) {
        const what = svc.what === layer.label.toLowerCase() ? svc.what : `${layer.label.toLowerCase()} (${svc.what})`
        const cur = acc.get(svc.code) ?? { code: svc.code, qty: 0, what, parts: [] }
        cur.qty += face.area
        cur.parts.push(`${face.label} ${face.area.toFixed(2).replace('.', ',')} m²`)
        acc.set(svc.code, cur)
      }
    }
  }
  return [...acc.values()]
}

/** Real-size tile of the finish textures (m). */
export const FINISH_TILE: Record<FinishTexture, [number, number]> = {
  madeira: [1.2, 0.8],
  brita: [0.4, 0.4],
  ceramica: [0.45, 0.45],
  pastilha: [0.1, 0.1],
  porcelanato: [TILE, TILE],
  textura: [0.35, 0.35],
}

/**
 * One finish layer as a flat slab (one face of a column or wall). Textured layers use the
 * world-projected texture so the tiles keep their real size.
 */
export function FinishSlab({
  layer,
  color,
  position,
  size,
  ghost,
  selected,
}: {
  layer: FinishDef
  color: string
  position: [number, number, number]
  size: [number, number, number]
  ghost?: boolean
  selected?: boolean
}) {
  const kind = layer.id === 'textura' || layer.id === 'ceramica' || layer.id === 'porcelanato' ? layer.id : null
  const roughness = layer.id === 'porcelanato' || layer.id === 'ceramica' ? 0.25 : layer.id === 'pintura' ? 0.6 : 0.95
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      {kind ? (
        <meshStandardMaterial
          key={`${materialKey(ghost)}-${kind}`}
          color={color}
          map={baseTexture(kind)}
          roughness={roughness}
          onBeforeCompile={triplanar(FINISH_TILE[kind])}
          customProgramCacheKey={() => 'triplanar'}
          {...ghostMaterial(ghost)}
        />
      ) : (
        <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={roughness} {...ghostMaterial(ghost)} />
      )}
      {selected && <SelectionEdges />}
    </mesh>
  )
}

/** The piece between two bands of finish (perfil, pastilha, filete), as a flat slab. */
export function TrimSlab({
  kind,
  color,
  position,
  size,
  ghost,
}: {
  kind: TrimKind
  color: string
  position: [number, number, number]
  size: [number, number, number]
  ghost?: boolean
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      {kind === 'pastilha' ? (
        <meshStandardMaterial
          key={`${materialKey(ghost)}-pastilha`}
          color={color}
          map={baseTexture('pastilha')}
          roughness={0.25}
          onBeforeCompile={triplanar(FINISH_TILE.pastilha)}
          customProgramCacheKey={() => 'triplanar'}
          {...ghostMaterial(ghost)}
        />
      ) : (
        <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={0.3} metalness={kind === 'aluminio' ? 0.35 : 0} {...ghostMaterial(ghost)} />
      )}
    </mesh>
  )
}

/**
 * Layers of one face, inner to outer, laid on a face whose outward normal is `normal`
 * (±1 on x or z of the local frame), starting at distance `offset` from the center.
 * `span` is the face width along it, `height` its height and `yCenter` its middle.
 * Each slab also covers its own thickness at the corners, so faces meet without gaps.
 * axis 'y' is a horizontal face (a beam's bottom): `span` runs along x and `height` along z.
 */
export function faceSlabs(
  layers: ColumnFinish[],
  axis: 'x' | 'y' | 'z',
  sign: 1 | -1,
  offset: number,
  span: number,
  height: number,
  yCenter: number,
  along = 0,
  wrap = true,
) {
  let grow = 0
  return COLUMN_FINISHES.filter((f) => layers.includes(f.id)).map((layer) => {
    const t = Math.max(layer.thickness, MIN_VISUAL_THICKNESS)
    const d = sign * (offset + grow + t / 2)
    grow += t
    const width = wrap ? span + 2 * grow : span
    const position: [number, number, number] =
      axis === 'x' ? [d, yCenter, along] : axis === 'y' ? [0, yCenter + d, along] : [along, yCenter, d]
    const size: [number, number, number] =
      axis === 'x' ? [t, height, width] : axis === 'y' ? [width, t, height] : [width, height, t]
    return { layer, position, size }
  })
}
