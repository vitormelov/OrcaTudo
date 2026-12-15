import * as THREE from 'three'
import type { ScreenProjector } from '@/engine/snap'

const v = new THREE.Vector3()

/** World → canvas pixel projector for screen-space snapping. */
export function screenProjector(
  camera: THREE.Camera,
  size: { width: number; height: number },
): ScreenProjector {
  return ([x, y, z]) => {
    v.set(x, y, z).project(camera)
    if (v.z > 1) return null
    return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height]
  }
}
