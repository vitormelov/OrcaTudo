import { markDragEnd } from '@/modules/shared'

/*
 * Drags on the drawing (moving a piece, its ends, a door along the wall, the selection
 * window, the section box): all go through here, so Esc can stop any of them.
 */

const running = new Set<() => void>()

/**
 * Follows the pointer until it is released, or until Esc: then `onEnd` gets `cancelled`,
 * and has to put things back as they were. Returns how to give up following it.
 */
export function trackDrag(onMove: (ev: PointerEvent) => void, onEnd: (cancelled: boolean, ev?: PointerEvent) => void): () => void {
  const stop = () => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', cancel)
    running.delete(cancel)
  }
  const onUp = (ev: PointerEvent) => {
    stop()
    onEnd(false, ev)
  }
  const cancel = () => {
    stop()
    onEnd(true)
    // The button is still down: letting it go must not count as a click.
    window.addEventListener('pointerup', markDragEnd, { once: true, capture: true })
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', cancel)
  running.add(cancel)
  return stop
}

/** Esc: stops the drag going on. False when there was none. */
export function cancelDrags(): boolean {
  const all = [...running]
  for (const cancel of all) cancel()
  return all.length > 0
}
