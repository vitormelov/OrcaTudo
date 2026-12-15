import type { ElementRecord } from '@/types'

export function createId(prefix = 'el'): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
}

export function stampMeta(now = Date.now()) {
  return { createdAt: now, updatedAt: now }
}

export function touchMeta(meta: ElementRecord['meta'], now = Date.now()) {
  return { ...meta, updatedAt: now }
}
