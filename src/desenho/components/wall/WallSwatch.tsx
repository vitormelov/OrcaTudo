import { layoutBands, type WallBand } from '@/geometry/wallBands'
import { COLORED_FINISHES, COLUMN_FINISHES } from '@/modules/finishes'

const BARE: Record<string, string> = {
  bloco_ceramico: '#c56a44',
  bloco_concreto: '#a9a8a3',
  tijolo: '#a8503a',
  drywall: '#e4e2dc',
  drywall_ru: '#b9d3c1',
  bloco_gesso: '#eceae4',
}

/** Small elevation of a wall face: its bands in their own colors. */
export function WallSwatch({ bands, height, material, className = '' }: { bands: WallBand[]; height: number; material: string; className?: string }) {
  const { bands: spans, trims } = layoutBands(bands, height)
  const y = (v: number) => (1 - v / height) * 36
  const color = (layers: string[], own: string) => {
    const outer = [...COLUMN_FINISHES].reverse().find((f) => layers.includes(f.id))
    if (!outer) return BARE[material] ?? BARE.bloco_ceramico
    return COLORED_FINISHES.includes(outer.id) ? own : (outer.color ?? own)
  }
  return (
    <svg width="28" height="36" viewBox="0 0 28 36" className={`shrink-0 rounded-[3px] border border-black/20 ${className}`} aria-hidden>
      {spans.map((b) => (
        <g key={b.index}>
          <rect x="0" y={y(b.y1)} width="28" height={y(b.y0) - y(b.y1)} fill={color(b.layers, b.color)} />
          {(b.layers.includes('ceramica') || b.layers.includes('porcelanato')) &&
            [7, 14, 21].map((x) => <line key={x} x1={x} x2={x} y1={y(b.y1)} y2={y(b.y0)} stroke="#0002" />)}
        </g>
      ))}
      {trims.map((t, i) => (
        <rect key={i} x="0" y={y(t.y1) - 0.4} width="28" height={Math.max(1.4, y(t.y0) - y(t.y1))} fill={t.color} />
      ))}
    </svg>
  )
}
