import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useEditorStore } from '@/store/editorStore'
import { excavationLevels } from '@/modules/site/excavation'
import type { ElementRecord, Level, Vec2 } from '@/types'

const DURATION = 0.5

interface Tween {
  fromZoom: number
  toZoom: number
  fromPos: THREE.Vector3
  toPos: THREE.Vector3
  fromTarget: THREE.Vector3
  toTarget: THREE.Vector3
  t: number
  /** Goes around the target instead of straight (which would cross the model) */
  around?: boolean
}

let boxCache = new THREE.Box3()
/** Footprint (x/z) of everything drawn, as computed by the last sceneBounds call. */
function planBox(elements: ElementRecord[], levels: Level[]) {
  sceneBounds(elements, levels)
  return boxCache
}

/** Bounding sphere of everything drawn (falls back to a small area around the origin). */
function sceneBounds(elements: ElementRecord[], levels: Level[]) {
  const box = new THREE.Box3()
  const elevation = new Map(levels.map((l) => [l.id, l]))
  const add = (p: Vec2, levelId: string, height = 3) => {
    const base = elevation.get(levelId)?.elevation ?? 0
    box.expandByPoint(new THREE.Vector3(p[0], base, p[1]))
    box.expandByPoint(new THREE.Vector3(p[0], base + height, p[1]))
  }
  for (const el of elements) {
    if (el.type === 'wall' || el.type === 'beam') {
      const h = Number(el.props.height ?? 2.8)
      add(el.props.start as Vec2, el.placement.levelId, h)
      add(el.props.end as Vec2, el.placement.levelId, h)
    } else if (el.type === 'column' || el.type === 'footing') {
      add(el.props.position as Vec2, el.placement.levelId, Number(el.props.height ?? 1))
    } else if (el.type === 'floor' || el.type === 'ceiling' || el.type === 'slab' || el.type === 'site') {
      for (const v of (el.props.vertices as Vec2[]) ?? []) add(v, el.placement.levelId, 0.1)
    }
  }
  // Visible bases (PDF) count too: right after an import the view must show them.
  const { underlays, viewMode, activeLevelId } = useEditorStore.getState()
  for (const u of underlays) {
    if (!u.visible || (viewMode === 'planta' && u.levelId !== activeLevelId)) continue
    const base = elevation.get(u.levelId)?.elevation ?? 0
    const r = Math.hypot(u.pixelWidth, u.pixelHeight) * u.metersPerPixel * 0.5
    box.expandByPoint(new THREE.Vector3(u.position[0] - r, base, u.position[1] - r))
    box.expandByPoint(new THREE.Vector3(u.position[0] + r, base, u.position[1] + r))
  }
  if (box.isEmpty()) {
    box.set(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 3, 6))
  }
  boxCache = box.clone()
  const sphere = box.getBoundingSphere(new THREE.Sphere())
  return { center: sphere.center, radius: Math.max(sphere.radius, 4) }
}

/** Box of the model for a section: everything drawn, every level, excavations' bottoms. */
export function sectionBounds(elements: ElementRecord[], levels: Level[]) {
  sceneBounds(elements, levels)
  const box = boxCache.clone()
  const elev = new Map(levels.map((l) => [l.id, l.elevation]))
  for (const el of elements) {
    if (el.type !== 'excavation') continue
    const y = (elev.get(el.placement.levelId) ?? 0) + (el.placement.offset ?? 0)
    for (const v of (el.props.vertices as Vec2[]) ?? []) box.expandByPoint(new THREE.Vector3(v[0], y, v[1]))
  }
  for (const l of levels) {
    box.expandByPoint(new THREE.Vector3(box.min.x, l.elevation, box.min.z))
    box.expandByPoint(new THREE.Vector3(box.min.x, l.elevation + l.height, box.min.z))
  }
  for (const el of elements) {
    if (el.type === 'excavation') box.expandByPoint(new THREE.Vector3(box.min.x, excavationLevels(el, levels).bottom, box.min.z))
  }
  return box
}

/** Height of the plan camera above the target (orthographic: only the direction matters) */
const PLAN_HEIGHT = 200

/**
 * Animates the camera to the preset requested through the store (3D, planta, enquadrar).
 * In planta the camera is orthographic, straight down: a real floor plan.
 */
export function CameraRig() {
  const command = useEditorStore((s) => s.cameraCommand)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const tween = useRef<Tween | null>(null)

  useEffect(() => {
    if (!command || !controls) return
    const { elements, levels } = useEditorStore.getState()
    const { center, radius } = sceneBounds(elements, levels)

    const st = useEditorStore.getState()
    if (st.viewMode === 'corte' && (camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const ortho = camera as THREE.OrthographicCamera
      const { min, max } = sectionBounds(elements, levels)
      const target = min.clone().add(max).multiplyScalar(0.5)
      const across = st.sectionDir === 'A'
      const w = Math.max(across ? max.x - min.x : max.z - min.z, 4) * 1.15 + 2
      const h = Math.max(max.y - min.y, 3) * 1.3
      // Room on the right for the level heads (name + cota), ~170 px.
      const LABELS = 170
      const zoom = THREE.MathUtils.clamp(Math.min((size.width - LABELS) / w, size.height / h), 3, 600)
      const shift = LABELS / 2 / zoom
      if (across) target.x += shift
      else target.z -= shift
      tween.current = {
        fromZoom: ortho.zoom,
        toZoom: zoom,
        fromPos: ortho.position.clone(),
        toPos: target.clone().add(across ? new THREE.Vector3(0, 0, PLAN_HEIGHT) : new THREE.Vector3(PLAN_HEIGHT, 0, 0)),
        fromTarget: controls.target.clone(),
        toTarget: target,
        t: 0,
      }
      return
    }

    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const ortho = camera as THREE.OrthographicCamera
      const { min, max } = planBox(elements, levels)
      const target = new THREE.Vector3((min.x + max.x) / 2, 0, (min.z + max.z) / 2)
      // Fit the drawing's footprint in the canvas, with a margin.
      const w = Math.max(max.x - min.x, 4) * 1.25
      const d = Math.max(max.z - min.z, 4) * 1.25
      const zoom = THREE.MathUtils.clamp(Math.min(size.width / w, size.height / d), 3, 600)
      tween.current = {
        fromZoom: ortho.zoom,
        toZoom: zoom,
        fromPos: ortho.position.clone(),
        // A hair off vertical so "up" on screen is −Z (north), as in the 3D top view.
        toPos: target.clone().add(new THREE.Vector3(0, PLAN_HEIGHT, 0.001)),
        fromTarget: controls.target.clone(),
        toTarget: target,
        t: 0,
      }
      return
    }

    const persp = camera as THREE.PerspectiveCamera
    const fov = THREE.MathUtils.degToRad(persp.fov)
    const distance = THREE.MathUtils.clamp((radius / Math.sin(fov / 2)) * 1.05, 6, 110)
    if (command.type === 'view' && command.dir) {
      const to = new THREE.Vector3(...command.dir).normalize()
      // Never exactly from above: "up" on screen would be undefined.
      if (to.y > 0.999) to.set(0, 1, 0.001)
      const target = command.frame ? center.clone() : controls.target.clone()
      const reach = command.frame ? distance : persp.position.distanceTo(controls.target)
      tween.current = {
        fromZoom: 1,
        toZoom: 1,
        fromPos: persp.position.clone(),
        toPos: target.clone().addScaledVector(to, reach),
        fromTarget: controls.target.clone(),
        toTarget: target,
        t: 0,
        around: true,
      }
      return
    }
    let dir: THREE.Vector3
    if (command.type === 'iso' || command.type === 'top') dir = new THREE.Vector3(1, 1.1, 1)
    else dir = persp.position.clone().sub(controls.target)
    dir.normalize()

    tween.current = {
      fromZoom: 1,
      toZoom: 1,
      fromPos: persp.position.clone(),
      toPos: center.clone().addScaledVector(dir, distance),
      fromTarget: controls.target.clone(),
      toTarget: center.clone(),
      t: 0,
    }
    // Keyed on the nonce (same preset twice re-runs it) and on the camera (switching
    // between planta and 3D swaps the camera and the controls).
  }, [command?.nonce, controls, camera])

  useFrame((_, delta) => {
    const tw = tween.current
    if (!tw || !controls) return
    tw.t = Math.min(1, tw.t + delta / DURATION)
    const k = 1 - Math.pow(1 - tw.t, 3)
    controls.target.lerpVectors(tw.fromTarget, tw.toTarget, k)
    if (tw.around) {
      const a = new THREE.Spherical().setFromVector3(tw.fromPos.clone().sub(tw.fromTarget))
      const b = new THREE.Spherical().setFromVector3(tw.toPos.clone().sub(tw.toTarget))
      const turn = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta))
      const now = new THREE.Spherical(a.radius + (b.radius - a.radius) * k, a.phi + (b.phi - a.phi) * k, a.theta + turn * k)
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(now.makeSafe()))
    } else camera.position.lerpVectors(tw.fromPos, tw.toPos, k)
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      camera.zoom = tw.fromZoom + (tw.toZoom - tw.fromZoom) * k
      camera.updateProjectionMatrix()
    }
    controls.update()
    if (tw.t >= 1) tween.current = null
  })

  return null
}
