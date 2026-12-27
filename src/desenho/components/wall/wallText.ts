import { FINISH_PRESETS, normalizeFinishes, type ColumnFinish } from '@/modules/finishes'
import { bandsForMaterial, DRY, WALL_MATERIALS } from '@/modules/wall'
import type { WallType } from '@/modules/wall/wallTypes'
import { TRIMS, type WallBand } from '@/geometry/wallBands'

/** Finishes a band can take, with the base coat they need on masonry. */
const CHOICES: { label: string; layers: ColumnFinish[]; masonryOnly?: boolean }[] = [
  { label: 'Sem acabamento', layers: [] },
  { label: 'Só reboco', layers: ['reboco'], masonryOnly: true },
  { label: 'Pintura', layers: ['reboco', 'pintura'] },
  { label: 'Gesso + pintura', layers: ['gesso', 'pintura'], masonryOnly: true },
  { label: 'Textura', layers: ['reboco', 'textura'] },
  { label: 'Cerâmica', layers: ['reboco', 'ceramica'] },
  { label: 'Porcelanato', layers: ['reboco', 'porcelanato'] },
]

export function finishChoices(material: string) {
  if (!DRY.includes(material)) return CHOICES
  return CHOICES.filter((c) => !c.masonryOnly).map((c) => ({ ...c, layers: c.layers.filter((l) => l !== 'reboco') }))
}

export const sameLayers = (a: string[], b: string[]) => a.length === b.length && a.every((l) => b.includes(l))

export function layersLabel(layers: string[]): string {
  const same = (c: { layers: string[] }) => sameLayers(c.layers, layers) || sameLayers(c.layers.filter((l) => l !== 'reboco'), layers)
  return (CHOICES.find(same) ?? FINISH_PRESETS.find(same))?.label ?? normalizeFinishes(layers).join(' + ')
}

export const materialLabel = (m: string) => WALL_MATERIALS.find((o) => o.value === m)?.label ?? m

export const metres = (n: number) => n.toFixed(2).replace('.', ',')
/** 0.15 → "15 cm"; 0.095 → "9,5 cm" */
export const centimetres = (n: number) => `${String(Math.round(n * 1000) / 10).replace('.', ',')} cm`

/** "Cerâmica até 1,50 m, faixa de pastilha, textura" */
export function faceSummary(bands: WallBand[]): string {
  return bands
    .map((b, i) => {
      const last = i === bands.length - 1
      const name = layersLabel(b.layers)
      const text = i === 0 ? name : name.toLowerCase()
      const trim = !last && b.trim ? `, ${TRIMS[b.trim.kind].label.toLowerCase().replace(/ \(.*\)/, '')}` : ''
      return last ? text : `${text} até ${metres(b.top ?? 0)} m${trim}`
    })
    .join(', ')
}

type Model = { label: string; type: Omit<WallType, 'id'> }

const paint: WallBand = { top: null, layers: ['reboco', 'pintura'], color: '#e9e3d6' }
const base = { material: 'bloco_ceramico', thickness: 0.15, height: 2.8 }

/** Starting points offered for a new wall. */
export const WALL_MODELS: Model[] = [
  { label: 'Simples', type: { ...base, name: 'Parede simples', bands: { a: [paint], b: [paint] } } },
  {
    label: 'Banheiro meia parede',
    type: {
      ...base,
      name: 'Banheiro meia parede',
      bands: {
        a: [
          { top: 1.5, layers: ['reboco', 'ceramica'], color: '#f4f6f7', trim: { kind: 'pastilha', color: TRIMS.pastilha.color } },
          { top: null, layers: ['reboco', 'textura'], color: '#e6dcc8' },
        ],
        b: [paint],
      },
    },
  },
  {
    label: 'Cerâmica até o teto',
    type: { ...base, name: 'Cerâmica até o teto', bands: { a: [{ top: null, layers: ['reboco', 'ceramica'], color: '#f4f6f7' }], b: [paint] } },
  },
  {
    label: 'Drywall',
    type: { material: 'drywall', thickness: 0.095, height: 2.8, name: 'Drywall', bands: bandsForMaterial({ a: [paint], b: [paint] }, 'drywall') },
  },
]
