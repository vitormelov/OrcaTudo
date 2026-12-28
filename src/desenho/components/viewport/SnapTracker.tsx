import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { snapToScene } from '@/engine/snap'
import { screenProjector } from '@/components/viewport/screen'
import { useEditorStore } from '@/store/editorStore'
import { registry } from '@/engine/registry'
import { useUnderlayTool } from '@/modules/underlay/tools'
import { sceneSnapCandidates, underlaySnapper } from '@/modules/snapCandidates'
import { canGrabUnderlay } from '@/modules/copy'
import { axisReference, lockToAxis, useAxisLock } from '@/modules/axisLock'

const SNAP_TOOLS = new Set([
  'floor.draw',
  'wall.draw',
  'room.draw',
  'measure',
  'door.place',
  'window.place',
  'footing.place',
  'column.place',
  'beam.draw',
  'slab.draw',
  'site.rect',
  'site.draw',
  'underlay.calibrate',
  'underlay.move',
  'copy.place',
  'copy',
  'move',
])

const hit = new THREE.Vector3()

/** Tracks cursor → vertex/grid snap on the active level plane. */
export function SnapTracker() {
  const { camera, pointer, raycaster, size } = useThree()
  const lastKey = useRef('')
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])

  useFrame(() => {
    // A base being dragged shows its own snap.
    if (useUnderlayTool.getState().dragged) return
    const store = useEditorStore.getState()
    // Listed tools plus any tool that creates an element (canteiro, escavação…)
    if (!SNAP_TOOLS.has(store.activeToolId) && !canGrabUnderlay() && !registry.getTool(store.activeToolId)?.elementType) {
      if (store.snapCursor !== null) store.setSnapCursor(null)
      if (useAxisLock.getState().lock) useAxisLock.getState().set(null)
      lastKey.current = ''
      return
    }

    const level =
      store.levels.find((l) => l.id === store.activeLevelId) ?? store.levels[0]
    const y = level?.elevation ?? 0
    plane.constant = -y

    raycaster.setFromCamera(pointer, camera)
    if (!raycaster.ray.intersectPlane(plane, hit)) {
      store.setSnapCursor(null)
      lastKey.current = ''
      return
    }

    const cursor: [number, number] = [
      ((pointer.x + 1) / 2) * size.width,
      ((1 - pointer.y) / 2) * size.height,
    ]
    const project = screenProjector(camera, size)
    const snap = lockToAxis(
      snapToScene(
        [hit.x, hit.y, hit.z],
        store.cameraDistance,
        sceneSnapCandidates(store),
        { cursor, project },
        underlaySnapper(store),
      ),
      axisReference(),
      y,
      project,
    )
    const key = `${snap.point[0]},${snap.point[1]},${y},${snap.kind}`
    if (key === lastKey.current) return
    lastKey.current = key
    store.setSnapCursor(snap.point, snap.kind)
  })

  return null
}
