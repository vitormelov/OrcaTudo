/** Colors of a PDF base on the site's white view, shared by the drawing and the import preview. */
type RGB = [number, number, number]

const luminance = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b

/** Line color, 0–255. Black and white: every line is black, so yellow and cyan stay readable. */
export function lineTone(r: number, g: number, b: number, monochrome?: boolean): RGB {
  if (monochrome) return [20, 20, 20]
  // Very light lines (white in CAD) would vanish.
  if (luminance(r, g, b) > 237) return [89, 89, 89]
  return [r, g, b]
}

/** Fill and letter color, 0–255. Black and white: shades of gray (white stays white). */
export function fillTone(r: number, g: number, b: number, monochrome?: boolean): RGB {
  if (!monochrome) return [r, g, b]
  const l = Math.round(luminance(r, g, b))
  return [l, l, l]
}
