/*
 * Geometry of the tool wheel (roda de atalhos). Pure functions, no React.
 */

/** Tools of the wheel, clockwise from the top. The positions never change. */
export const WHEEL_TOOLS = [
  { id: 'select', label: 'Selecionar', icon: 'select' },
  { id: 'measure', label: 'Medir', icon: 'measure' },
  { id: 'delete', label: 'Apagar', icon: 'delete' },
  { id: 'align', label: 'Alinhar', icon: 'align' },
  { id: 'copy', label: 'Copiar', icon: 'copy' },
  { id: 'move', label: 'Mover', icon: 'move' },
  { id: 'edit', label: 'Editar', icon: 'edit' },
] as const

export const OUTER = 124
/** Inside this radius nothing is picked: letting go there cancels */
export const INNER = 40

/** Slice under an offset from the center (y grows down); null in the middle. */
export function sliceAt(dx: number, dy: number, count: number): number | null {
  if (Math.hypot(dx, dy) < INNER) return null
  const step = 360 / count
  const clockwiseFromTop = (Math.atan2(dx, -dy) * 180) / Math.PI
  return Math.floor((((clockwiseFromTop + step / 2) % 360) + 360) % 360 / step)
}

/** Keeps the whole wheel on the screen when it opens near an edge. */
export function wheelCenter(x: number, y: number, width: number, height: number): { x: number; y: number } {
  const m = OUTER + 8
  const fit = (v: number, size: number) => (size < 2 * m ? size / 2 : Math.min(size - m, Math.max(m, v)))
  return { x: fit(x, width), y: fit(y, height) }
}

/** SVG path of slice i, centered on 0,0. */
export function slicePath(i: number, count: number): string {
  const step = 360 / count
  const at = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180
    return `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`
  }
  const a0 = i * step - step / 2
  const a1 = a0 + step
  return `M${at(a0, INNER)} L${at(a0, OUTER)} A${OUTER} ${OUTER} 0 0 1 ${at(a1, OUTER)} L${at(a1, INNER)} A${INNER} ${INNER} 0 0 0 ${at(a0, INNER)} Z`
}
