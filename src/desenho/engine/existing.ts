/*
 * "Já existe no local": what is drawn but not going to be built, so it stays out of the
 * budget. `props.existing` lists the parts that are already there: 'base' is the piece
 * itself (the masonry, the concrete), the others are its finishes; '*' is all of it.
 * Without the prop everything is new. A finish added later is new, unless it is '*'.
 */
import type { ElementRecord } from '../types/index.ts'

export const ALL = '*'
export const BASE = 'base'
/** Existing pieces are drawn in this gray, like existing walls in a reform drawing. */
export const EXISTING_COLOR = '#6b7280'

/** One piece of an element that can be new or already there. */
export interface ElementPart {
  id: string
  label: string
  /** The piece itself, not a finish over it */
  body?: boolean
}

type WithProps = Pick<ElementRecord, 'type' | 'props'>

export function existingParts(el: WithProps): string[] {
  return Array.isArray(el.props.existing) ? el.props.existing.map(String) : []
}

export function isExisting(el: WithProps, part: string): boolean {
  const list = existingParts(el)
  return list.includes(ALL) || list.includes(part)
}

export const fullyExisting = (el: WithProps) => existingParts(el).includes(ALL)

/** The piece itself is already there (it may still take new finishes). */
export function structureExists(el: WithProps): boolean {
  const list = existingParts(el)
  if (list.includes(ALL) || list.includes(BASE)) return true
  // A floor has no 'base': its layers are the parts.
  return el.type === 'floor' && list.some((id) => id !== 'rodape')
}

/** The piece is there and only its finishes will be done. */
export function onlyFinishes(parts: ElementPart[]): string[] {
  const body = parts.filter((p) => p.body).map((p) => p.id)
  return body.length ? body : [ALL]
}

export type ExistingMode = 'tudo' | 'acabamento' | 'nada' | 'escolha'

/** How the element's parts stand, for the panel's buttons. */
export function existingMode(el: WithProps, parts: ElementPart[]): ExistingMode {
  if (fullyExisting(el)) return 'nada'
  const there = parts.filter((p) => isExisting(el, p.id))
  if (!there.length) return 'tudo'
  if (parts.every((p) => !!p.body === isExisting(el, p.id))) return 'acabamento'
  return there.length === parts.length ? 'nada' : 'escolha'
}

/** The list after marking one part as new or as already there. */
export function setPart(el: WithProps, parts: ElementPart[], id: string, there: boolean): string[] | undefined {
  const next = parts.map((p) => p.id).filter((p) => (p === id ? there : isExisting(el, p)))
  return next.length ? next : undefined
}
