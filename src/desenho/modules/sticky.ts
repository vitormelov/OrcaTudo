import { registry } from '@/engine/registry'
import type { ElementRecord } from '@/types'

/*
 * "Última configuração": what was last chosen in the panel for each type (largura do
 * arruamento, altura da parede…) is remembered and used by the next one drawn.
 * Only the drawing tools use it; copies keep their own props.
 */

const KEY = 'quantifica.sticky'

function load(): Record<string, Record<string, unknown>> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    return {}
  }
}

const memory = load()

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory))
  } catch {
    // storage full or blocked: keep it for this session only
  }
}

/** Props remembered for this type (empty when nothing was chosen yet). */
export function stickyProps(type: string): Record<string, unknown> {
  return { ...(memory[type] ?? {}) }
}

/** Remembers the sticky props of `el` that `changed` touched (after the panel edit). */
export function rememberProps(el: ElementRecord, changed: string[]) {
  const keys = registry.get(el.type)?.stickyProps
  if (!keys) return
  const touched = keys.filter((k) => changed.includes(k))
  if (!touched.length) return
  memory[el.type] = { ...(memory[el.type] ?? {}) }
  for (const k of touched) {
    if (el.props[k] === undefined) delete memory[el.type][k]
    else memory[el.type][k] = structuredClone(el.props[k])
  }
  save()
}

/** Takes every sticky prop from an existing element (e.g. continuing an arruamento). */
export function rememberAll(el: ElementRecord) {
  const keys = registry.get(el.type)?.stickyProps
  if (keys) rememberProps(el, keys)
}
