/*
 * Barracão, guarita e telheiro: how they are closed and what the floor is made of. Pure
 * functions, shared by the 3D model and by the quantities, so both always agree.
 *
 * The SEINFRA barracão (C0369) is only posts, roof and power: walls and floor are services
 * of their own.
 */

export type ShedClosure = 'fechado' | 'meia' | 'aberto'
export type ShedWall = 'compensado' | 'metalica' | 'bloco'
export type ShedFloor = 'terra' | 'brita' | 'contrapiso' | 'ceramica'
export type ShedUse = 'refeitorio' | 'banheiro' | 'escritorio' | 'almoxarifado' | 'cimento' | 'guarita'

export const SHED_CLOSURES: Record<ShedClosure, { label: string }> = {
  fechado: { label: 'Fechado' },
  meia: { label: 'Meia parede (1,10 m)' },
  aberto: { label: 'Aberto, sem paredes' },
}

export const SHED_WALLS: Record<ShedWall, { label: string; code: string; thickness: number; openingsIncluded: boolean }> = {
  // The sheets of the tapume services already come with the door and its hardware.
  compensado: { label: 'Chapa compensada', code: '01.006.002', thickness: 0.04, openingsIncluded: true },
  metalica: { label: 'Chapa metálica', code: '01.006.003', thickness: 0.04, openingsIncluded: true },
  bloco: { label: 'Bloco cerâmico', code: '04.010.001', thickness: 0.09, openingsIncluded: false },
}

export const SHED_FLOORS: Record<ShedFloor, { label: string; height: number; services: { code: string; what: string }[] }> = {
  terra: { label: 'Terra compactada', height: 0.02, services: [{ code: '03.003.001', what: 'compactação do chão' }] },
  brita: { label: 'Camada de brita (5 cm)', height: 0.05, services: [{ code: '03.003.010', what: 'camada de brita' }] },
  contrapiso: {
    label: 'Contrapiso',
    height: 0.12,
    services: [
      { code: '03.002.001', what: 'lastro sob o contrapiso' },
      { code: '08.002.010', what: 'contrapiso' },
    ],
  },
  ceramica: {
    label: 'Cerâmica sobre contrapiso',
    height: 0.12,
    services: [
      { code: '03.002.001', what: 'lastro sob o contrapiso' },
      { code: '08.002.010', what: 'contrapiso sob a cerâmica' },
      { code: '08.001.001', what: 'piso cerâmico' },
    ],
  },
}

const DOOR = '01.006.004'
const WINDOW = '01.006.005'
export const HALF_WALL = 1.1
const DOOR_H = 2.1
/** Guarita: peitoril and verga of the glazing band */
export const GUARITA_SILL = 1.0
export const GUARITA_LINTEL = 0.3

const pick = <K extends string>(table: Record<K, unknown>, v: unknown, fallback: K): K =>
  typeof v === 'string' && Object.hasOwn(table, v) ? (v as K) : fallback
export const closureOf = (v: unknown) => pick(SHED_CLOSURES, v, 'fechado')
export const wallOf = (v: unknown) => pick(SHED_WALLS, v, 'compensado')
export const floorOf = (v: unknown) => pick(SHED_FLOORS, v, 'contrapiso')

export interface ShedSpec {
  /** Along X (front), m */
  length: number
  depth: number
  height: number
  use: ShedUse
  closure: ShedClosure
  wall: ShedWall
  floor: ShedFloor
}

/** Where everything goes: heights, door and windows (all on the front). */
export function shedLayout({ length: L, depth: D, height: H, use, closure, floor }: ShedSpec) {
  const floorH = SHED_FLOORS[floor].height
  const wallH = H - floorH
  const leaves = use === 'almoxarifado' || use === 'cimento' ? 2 : 1
  // A front shorter than the door would have it sticking out of the corner.
  const doorW = Math.min(leaves === 2 ? 1.6 : 0.9, L - 0.2)
  const doorX = Math.max(0, L / 2 - 0.4 - doorW / 2)
  const row = (first: number, step: number, n: number) => Array.from({ length: Math.max(1, n) }, (_, i) => -L / 2 + first + i * step)
  const full = closure === 'fechado'
  // Kept only where they don't run into the door.
  const fits = (w: number) => (x: number) => x + w / 2 < doorX - doorW / 2 - 0.05
  const windows = !full
    ? []
    : use === 'escritorio' || use === 'refeitorio'
      ? row(1.1, 2.2, Math.floor((L - doorW - 1) / 2.2))
      : use === 'almoxarifado'
        ? [-L / 2 + 1.1]
        : []
  const high = full && use === 'banheiro' ? row(0.7, 1.1, Math.floor((L - doorW - 0.6) / 1.1)) : []
  return {
    floorH,
    wallH,
    /** The roof is this much higher at the front */
    rise: Math.min(0.6, D * 0.12),
    door: { width: doorW, x: doorX, leaves },
    windows: windows.filter(fits(1.1)),
    highWindows: high.filter(fits(0.6)),
  }
}

/** Walls of the shed: gross area, and the openings in it. */
export function shedWalls(s: ShedSpec) {
  const { length: L, depth: D } = s
  const { wallH, rise, door, windows, highWindows } = shedLayout(s)
  const perimeter = 2 * (L + D)
  if (s.use === 'guarita') {
    const doorW = 0.8
    const glass = Math.max(0, perimeter - doorW - 0.2) * (wallH - GUARITA_LINTEL - GUARITA_SILL)
    return { perimeter, gross: perimeter * wallH, doors: 1, doorArea: doorW * DOOR_H, windowArea: glass }
  }
  if (s.closure === 'aberto') return { perimeter, gross: 0, doors: 0, doorArea: 0, windowArea: 0 }
  if (s.closure === 'meia') return { perimeter, gross: (perimeter - door.width) * HALF_WALL, doors: 0, doorArea: 0, windowArea: 0 }
  return {
    perimeter,
    // four walls, the two triangles on the sides and the strip over the front one
    gross: perimeter * wallH + D * rise + L * rise,
    doors: door.leaves,
    doorArea: door.width * DOOR_H,
    windowArea: windows.length * 1.1 * 1.0 + highWindows.length * 0.6 * 0.4,
  }
}

export interface ShedService {
  code: string
  quantity: number
  reason: string
}

const f2 = (n: number) => n.toFixed(2).replace('.', ',')

export function floorServices(floor: ShedFloor, area: number, name: string): ShedService[] {
  return SHED_FLOORS[floor].services.map((s) => ({ code: s.code, quantity: area, reason: `${name}: ${s.what}, ${f2(area)} m²` }))
}

/** What walls and floor add to the bare shed. */
export function shedServices(s: ShedSpec, name: string): ShedService[] {
  const out: ShedService[] = []
  const w = shedWalls(s)
  const wall = SHED_WALLS[s.wall]
  if (w.gross > 0) {
    const what = `${name}: ${s.use !== 'guarita' && s.closure === 'meia' ? 'meia parede' : 'paredes'} em ${wall.label.toLowerCase()}`
    if (wall.openingsIncluded || w.doors + w.windowArea === 0) {
      out.push({ code: wall.code, quantity: w.gross, reason: `${what}, ${f2(w.gross)} m²${w.doors ? ' (portas e janelas já incluídas)' : ''}` })
    } else {
      const net = Math.max(0, w.gross - w.doorArea - w.windowArea)
      out.push({ code: wall.code, quantity: net, reason: `${what}, ${f2(w.gross)} m² menos portas e janelas = ${f2(net)} m²` })
      out.push({ code: DOOR, quantity: w.doors, reason: `${name}: ${w.doors === 2 ? 'porta de duas folhas' : 'porta'}` })
      if (w.windowArea > 0) out.push({ code: WINDOW, quantity: w.windowArea, reason: `${name}: janelas, ${f2(w.windowArea)} m²` })
    }
  }
  return [...out, ...floorServices(s.floor, s.length * s.depth, name)]
}
