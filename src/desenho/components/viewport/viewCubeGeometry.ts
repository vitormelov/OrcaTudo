/*
 * View cube: which way each spot of the cube looks from. Directions go from the model to
 * the camera, in world axes: +Z is the front, +X the right side, +Y the top.
 */
export type Dir = [number, number, number]
export type CubeFace = 'front' | 'back' | 'left' | 'right' | 'top'

export const CUBE_FACES: { id: CubeFace; label: string; css: string }[] = [
  { id: 'front', label: 'Frente', css: '' },
  { id: 'right', label: 'Direita', css: 'rotateY(90deg)' },
  { id: 'back', label: 'Trás', css: 'rotateY(180deg)' },
  { id: 'left', label: 'Esquerda', css: 'rotateY(-90deg)' },
  { id: 'top', label: 'Cima', css: 'rotateX(90deg)' },
]

/** Direction of a cell of a face; x goes right and y down, −1 to 1 (0,0 is the middle). */
export function cellDirection(face: CubeFace, x: number, y: number): Dir {
  // The camera never goes under the ground: the lower edge looks from the side.
  const up = Math.max(0, -y)
  if (face === 'front') return [x, up, 1]
  if (face === 'right') return [1, up, -x]
  if (face === 'back') return [-x, up, -1]
  if (face === 'left') return [-1, up, x]
  return [x, 1, y]
}

/** Name of where the camera is, e.g. "Frente, direita e cima". */
export function directionName([x, y, z]: Dir): string {
  const l = Math.hypot(x, y, z) || 1
  // Seen from less than ~22° off an axis, the other ones don't count.
  const T = 0.38
  const flat = Math.hypot(x, z) || 1
  const names: string[] = []
  if (y / l < 0.93) {
    if (z / flat > T) names.push('frente')
    if (z / flat < -T) names.push('trás')
    if (x / flat > T) names.push('direita')
    if (x / flat < -T) names.push('esquerda')
  }
  if (y / l > T) names.push('cima')
  const text = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : (names[0] ?? '')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** CSS matrix that turns the cube the way the camera sees the model (`view`: world → camera). */
export function cubeMatrix(view: ArrayLike<number>): string {
  // CSS y points down: flip y on both sides.
  const f = [1, -1, 1]
  const m: number[] = []
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) m.push(Number((view[c * 4 + r] * f[c] * f[r]).toFixed(5)) + 0)
    m.push(0)
  }
  return `matrix3d(${[...m, 0, 0, 0, 1].join(',')})`
}
