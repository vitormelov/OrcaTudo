import type { ElementPlacement, Level } from '@/types'
import { createId } from '@/utils/id'

export const MAX_LEVELS = 12
export const DEFAULT_STORY_HEIGHT = 3

const LEVEL_NAMES = ['Térreo']

export function createDefaultLevels(): Level[] {
  return [
    {
      id: createId('lvl'),
      name: LEVEL_NAMES[0],
      elevation: 0,
      height: DEFAULT_STORY_HEIGHT,
      index: 0,
    },
  ]
}

/**
 * Rebuild absolute elevations from the térreo (index 0, whose elevation is kept): levels
 * above stack up on each story height, subsolos (negative index) stack down.
 */
export function recomputeElevations(levels: Level[]): Level[] {
  const sorted = [...levels].sort((a, b) => a.index - b.index)
  const g = Math.max(0, sorted.findIndex((l) => l.index === 0))
  const out = sorted.map((l, i) => ({ ...l, index: i - g }))
  for (let i = g + 1; i < out.length; i++) out[i].elevation = out[i - 1].elevation + out[i - 1].height
  for (let i = g - 1; i >= 0; i--) out[i].elevation = out[i + 1].elevation - out[i].height
  return out
}

/** Usual name of a new level at this index (1º Pavimento, 1º Subsolo…). */
export function defaultLevelName(index: number) {
  if (index === 0) return 'Térreo'
  return index > 0 ? `${index}º Pavimento` : `${-index}º Subsolo`
}

/** A new level on top (or, `below`, under the lowest one, as a subsolo). */
export function addLevel(levels: Level[], opts: { name?: string; below?: boolean } = {}): Level[] | null {
  if (levels.length >= MAX_LEVELS) return null
  const sorted = recomputeElevations(levels)
  const edge = opts.below ? sorted[0] : sorted[sorted.length - 1]
  const index = edge.index + (opts.below ? -1 : 1)
  const next: Level = {
    id: createId('lvl'),
    name: opts.name?.trim() || defaultLevelName(index),
    elevation: opts.below ? edge.elevation - DEFAULT_STORY_HEIGHT : edge.elevation + edge.height,
    height: DEFAULT_STORY_HEIGHT,
    index,
  }
  return recomputeElevations([...sorted, next])
}

export function addLevelAbove(levels: Level[]): Level[] | null {
  return addLevel(levels)
}

/** Removes the top level or the lowest subsolo (`id`); the térreo stays. */
export function removeEdgeLevel(levels: Level[], id: string): Level[] | null {
  const sorted = recomputeElevations(levels)
  const lvl = sorted.find((l) => l.id === id)
  if (!lvl || lvl.index === 0) return null
  if (lvl !== sorted[0] && lvl !== sorted[sorted.length - 1]) return null
  return recomputeElevations(sorted.filter((l) => l.id !== id))
}

export function removeTopLevel(levels: Level[]): Level[] | null {
  if (levels.length <= 1) return null
  const sorted = recomputeElevations(levels)
  const top = sorted[sorted.length - 1]
  return top.index === 0 ? null : removeEdgeLevel(sorted, top.id)
}

export function getLevelElevation(
  levels: Level[],
  levelId: string | undefined,
): number {
  if (!levelId) return 0
  return levels.find((l) => l.id === levelId)?.elevation ?? 0
}

export function getElementWorldElevation(
  levels: Level[],
  placement: ElementPlacement | undefined,
): number {
  const base = getLevelElevation(levels, placement?.levelId)
  return base + (placement?.offset ?? 0)
}

export function defaultPlacement(levelId: string): ElementPlacement {
  return { levelId, offset: 0 }
}
