import { ghostMaterial, materialKey } from '@/modules/shared'
import { triplanar, surfaceTexture } from '@/modules/appearance'
import { baseTexture, FINISH_TILE, type FinishTexture } from '@/modules/finishes'
import type { LayerLook } from '@/modules/floor/layers'

const TEXTURE: Partial<Record<LayerLook, FinishTexture>> = {
  argamassa: 'textura',
  granulado: 'textura',
  brita: 'brita',
  ceramica: 'ceramica',
  porcelanato: 'porcelanato',
  madeira: 'madeira',
}
const GLOSSY: LayerLook[] = ['ceramica', 'porcelanato', 'granulado']

/** Material of a floor layer, with its texture at real size. */
export function LayerMaterial({ look, color, ghost }: { look: LayerLook; color: string; ghost?: boolean }) {
  const kind = TEXTURE[look]
  const roughness = GLOSSY.includes(look) ? 0.3 : look === 'madeira' ? 0.55 : 0.9
  if (!kind && look !== 'concreto') {
    return <meshStandardMaterial key={materialKey(ghost)} color={color} roughness={0.7} {...ghostMaterial(ghost)} />
  }
  return (
    <meshStandardMaterial
      key={`${materialKey(ghost)}-${look}`}
      color={color}
      map={kind ? baseTexture(kind) : surfaceTexture('concreto')}
      roughness={roughness}
      onBeforeCompile={triplanar(kind ? FINISH_TILE[kind] : [1.2, 1.2])}
      customProgramCacheKey={() => 'triplanar'}
      {...ghostMaterial(ghost)}
    />
  )
}
