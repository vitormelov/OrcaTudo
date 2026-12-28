import { useEffect, useRef } from 'react'
import type { PdfPage } from '@/utils/pdf'
import { SEG } from '@/utils/pdf/vectors'
import { fillTone, lineTone } from '@/utils/pdf/tone'

/** Longest side of the preview, in pixels (twice what the window shows, for sharp screens) */
const SIDE = 1800

/**
 * The page as it will look in the drawing: same lines, fills and colors as `UnderlayLayer`,
 * drawn thin on a canvas. `picture` is its photo part (logos, or the whole scanned page).
 */
export function PdfPreview({ page, picture, monochrome }: { page: PdfPage; picture: ImageBitmap | null; monochrome: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const k = SIDE / Math.max(page.width, page.height)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = Math.round(page.width * k)
    canvas.height = Math.round(page.height * k)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    if (picture) {
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(picture, 0, 0, canvas.width, canvas.height)
      if (monochrome) {
        ctx.globalCompositeOperation = 'saturation'
        ctx.fillStyle = '#808080'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.globalCompositeOperation = 'source-over'
      }
    }
    const v = page.vectors
    if (!v) return
    ctx.scale(k, k)
    // Neighbors of the same color go in one path: faster, and no seams between triangles.
    const { fillIndex: ix, fillPositions: fp, fillColors: fc } = v
    let color = ''
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i]
      const c = `rgb(${fillTone(fc[a * 3], fc[a * 3 + 1], fc[a * 3 + 2], monochrome)})`
      if (c !== color) {
        if (color) ctx.fill()
        color = ctx.fillStyle = c
        ctx.beginPath()
      }
      ctx.moveTo(fp[a * 2], fp[a * 2 + 1])
      ctx.lineTo(fp[ix[i + 1] * 2], fp[ix[i + 1] * 2 + 1])
      ctx.lineTo(fp[ix[i + 2] * 2], fp[ix[i + 2] * 2 + 1])
    }
    if (color) ctx.fill()
    ctx.lineWidth = 0.9 / k
    color = ''
    let inPath = 0
    for (let i = 0; i < v.kinds.length; i++) {
      if (v.kinds[i] === SEG.hidden) continue
      const c = `rgb(${lineTone(v.colors[i * 3], v.colors[i * 3 + 1], v.colors[i * 3 + 2], monochrome)})`
      // Very long paths get slow to stroke.
      if (c !== color || inPath > 2000) {
        if (color) ctx.stroke()
        color = ctx.strokeStyle = c
        inPath = 0
        ctx.beginPath()
      }
      inPath++
      ctx.moveTo(v.positions[i * 4], v.positions[i * 4 + 1])
      ctx.lineTo(v.positions[i * 4 + 2], v.positions[i * 4 + 3])
    }
    if (color) ctx.stroke()
  }, [page, picture, monochrome, k])

  return <canvas ref={ref} aria-label="Prévia do PDF" className="max-h-full max-w-full bg-white shadow-[var(--shadow-sm)]" />
}
