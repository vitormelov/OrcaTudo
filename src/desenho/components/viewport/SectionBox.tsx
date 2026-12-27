import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { trackDrag } from '@/modules/drag'
import type { ElementRecord, Vec3 } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { sectionBounds } from '@/components/viewport/CameraRig'
import { edgesOf } from '@/modules/align'
import { verticalExtent } from '@/modules/viewRange'

/*
 * Caixa de corte (like Revit's section box) for the 3D view: everything outside the box is
 * cut away. Six blue arrows, one per face, drag that face along its axis.
 */

interface SectionBoxState {
  enabled: boolean
  min: Vec3
  max: Vec3
}

export const useSectionBox = create<SectionBoxState>(() => ({ enabled: false, min: [-5, -2, -5], max: [5, 4, 5] }))

const MARGIN = 0.3
const MIN_SIZE = 0.1

/** World bounds of elements (plan outline + vertical extent). */
function boundsOf(elements: ElementRecord[]): { min: Vec3; max: Vec3 } | null {
  const levels = useEditorStore.getState().levels
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  const add = (x: number, z: number) => {
    min[0] = Math.min(min[0], x)
    max[0] = Math.max(max[0], x)
    min[2] = Math.min(min[2], z)
    max[2] = Math.max(max[2], z)
  }
  for (const el of elements) {
    const edges = edgesOf(el)
    for (const e of edges) {
      add(e.a[0], e.a[1])
      add(e.b[0], e.b[1])
    }
    const p = el.props
    if (!edges.length && Array.isArray(p.position)) add(Number(p.position[0]), Number(p.position[1]))
    for (const v of (Array.isArray(p.vertices) ? p.vertices : []) as [number, number][]) add(v[0], v[1])
    const [y0, y1] = verticalExtent(el, levels)
    min[1] = Math.min(min[1], y0)
    max[1] = Math.max(max[1], y1)
  }
  if (!Number.isFinite(min[0]) || !Number.isFinite(min[1])) return null
  return {
    min: [min[0] - MARGIN, min[1] - MARGIN, min[2] - MARGIN],
    max: [max[0] + MARGIN, max[1] + MARGIN, max[2] + MARGIN],
  }
}

/** Turns the box on around everything (or off). */
export function toggleSectionBox() {
  const st = useSectionBox.getState()
  if (st.enabled) {
    useSectionBox.setState({ enabled: false })
    return
  }
  const b = boundsOf(useEditorStore.getState().elements)
  useSectionBox.setState({ enabled: true, ...(b ?? {}) })
}

/** Like Revit's BX: a box around the selected elements (or everything). */
export function sectionBoxAroundSelection() {
  const s = useEditorStore.getState()
  const picked = s.elements.filter((e) => s.selectedIds.includes(e.id))
  const b = boundsOf(picked.length ? picked : s.elements)
  if (!b) return
  useSectionBox.setState({ enabled: true, ...b })
  if (s.viewMode === 'planta') s.requestCamera('iso')
  s.notify(picked.length ? 'Caixa de corte em volta da seleção · arraste as setas azuis' : 'Caixa de corte ligada')
}

export function resetSectionBox() {
  const b = boundsOf(useEditorStore.getState().elements)
  if (b) useSectionBox.setState({ enabled: true, ...b })
}

/** True when the box is cutting the 3D view and the point is outside it. */
export function outsideSectionBox(p: THREE.Vector3): boolean {
  const st = useSectionBox.getState()
  if (!st.enabled || useEditorStore.getState().viewMode !== '3d') return false
  const e = 1e-4
  return (
    p.x < st.min[0] - e ||
    p.x > st.max[0] + e ||
    p.y < st.min[1] - e ||
    p.y > st.max[1] + e ||
    p.z < st.min[2] - e ||
    p.z > st.max[2] + e
  )
}

function isElementObject(o: THREE.Object3D): boolean {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) if (x.userData?.elementId) return true
  return false
}

/** Clipping of the model (only elements: helpers, cursor and grid stay whole) + the box. */
export function SectionBox() {
  const enabled = useSectionBox((s) => s.enabled)
  const min = useSectionBox((s) => s.min)
  const max = useSectionBox((s) => s.max)
  const mode = useEditorStore((s) => s.viewMode)
  const sectionDir = useEditorStore((s) => s.sectionDir)
  const elements = useEditorStore((s) => s.elements)
  const levels = useEditorStore((s) => s.levels)
  const { gl, scene } = useThree()
  const active = enabled && mode === '3d'

  // Corte: one plane through the middle of the model removes the half facing the camera.
  const cut = useMemo(() => {
    if (mode !== 'corte') return null
    const b = sectionBounds(elements, levels)
    const c = b.min.clone().add(b.max).multiplyScalar(0.5)
    return sectionDir === 'A'
      ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), c.z)]
      : [new THREE.Plane(new THREE.Vector3(-1, 0, 0), c.x)]
    // only re-cut when the view opens or the model's extent changes enough to matter
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, sectionDir, levels, elements.length])

  const planes = useMemo(
    () => [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -min[0]),
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), max[0]),
      new THREE.Plane(new THREE.Vector3(0, 1, 0), -min[1]),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), max[1]),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), -min[2]),
      new THREE.Plane(new THREE.Vector3(0, 0, -1), max[2]),
    ],
    [min, max],
  )

  useEffect(() => {
    gl.localClippingEnabled = true
  }, [gl])

  // Materials come and go with the elements: keep every element material pointing at the planes.
  useFrame(() => {
    const target = cut ?? (active ? planes : null)
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
      if (!m || !isElementObject(o)) return
      for (const mat of Array.isArray(m) ? m : [m]) {
        if (mat.clippingPlanes !== target) {
          mat.clippingPlanes = target
          // Cut solids show their inside faces, so a cut column reads as solid, not hollow.
          if (target) {
            if (mat.userData.sideBeforeCut === undefined) mat.userData.sideBeforeCut = mat.side
            mat.side = THREE.DoubleSide
          } else if (mat.userData.sideBeforeCut !== undefined) {
            mat.side = mat.userData.sideBeforeCut
            delete mat.userData.sideBeforeCut
          }
          mat.needsUpdate = true
        }
      }
    })
  })

  if (!active) return null
  return <BoxGizmo min={min} max={max} />
}

const AXES: { axis: 0 | 1 | 2; side: 'min' | 'max'; dir: Vec3 }[] = [
  { axis: 0, side: 'min', dir: [-1, 0, 0] },
  { axis: 0, side: 'max', dir: [1, 0, 0] },
  { axis: 1, side: 'min', dir: [0, -1, 0] },
  { axis: 1, side: 'max', dir: [0, 1, 0] },
  { axis: 2, side: 'min', dir: [0, 0, -1] },
  { axis: 2, side: 'max', dir: [0, 0, 1] },
]

function BoxGizmo({ min, max }: { min: Vec3; max: Vec3 }) {
  const edges = useMemo(() => {
    const [x0, y0, z0] = min
    const [x1, y1, z1] = max
    const c = (x: number, y: number, z: number): Vec3 => [x, y, z]
    const pts: Vec3[] = []
    const seg = (a: Vec3, b: Vec3) => pts.push(a, b)
    for (const y of [y0, y1]) {
      seg(c(x0, y, z0), c(x1, y, z0))
      seg(c(x1, y, z0), c(x1, y, z1))
      seg(c(x1, y, z1), c(x0, y, z1))
      seg(c(x0, y, z1), c(x0, y, z0))
    }
    for (const [x, z] of [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ])
      seg(c(x, y0, z), c(x, y1, z))
    return pts
  }, [min, max])

  return (
    <group>
      <Line points={edges} segments color="#2563eb" lineWidth={1.4} raycast={() => null} />
      {AXES.map((a) => (
        <FaceArrow key={`${a.axis}${a.side}`} {...a} min={min} max={max} />
      ))}
    </group>
  )
}

const tmpV = new THREE.Vector3()
const ndc = new THREE.Vector2()
const ray = new THREE.Raycaster()

/** Blue arrow at the middle of a face; drag it to move that face. Same size on screen. */
function FaceArrow({ axis, side, dir, min, max }: { axis: 0 | 1 | 2; side: 'min' | 'max'; dir: Vec3; min: Vec3; max: Vec3 }) {
  const group = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  const [dragging, setDragging] = useState(false)
  const { camera, gl, size } = useThree()
  const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
  center[axis] = side === 'min' ? min[axis] : max[axis]
  const quaternion = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir)),
    [dir],
  )

  useFrame(() => {
    const g = group.current
    if (!g) return
    g.getWorldPosition(tmpV)
    const persp = camera as THREE.PerspectiveCamera
    const dist = tmpV.distanceTo(camera.position)
    const mpp = (2 * dist * Math.tan(THREE.MathUtils.degToRad(persp.fov ?? 45) / 2)) / size.height
    g.scale.setScalar(mpp * 26)
  })

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.nativeEvent.button !== 0) return
    e.stopPropagation()
    const rect = gl.domElement.getBoundingClientRect()
    const axisDir = new THREE.Vector3(...dir)
    const origin = new THREE.Vector3(...center)
    // Where along the axis the pointer ray passes closest: that is the face's new position.
    const along = (ev: PointerEvent) => {
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      const w0 = origin.clone().sub(ray.ray.origin)
      const b = axisDir.dot(ray.ray.direction)
      const d = axisDir.dot(w0)
      const e2 = ray.ray.direction.dot(w0)
      const denom = 1 - b * b
      if (denom < 1e-6) return null
      return (b * e2 - d) / denom
    }
    const start = along(e.nativeEvent)
    if (start == null) return
    const base = side === 'min' ? min[axis] : max[axis]
    const sign = side === 'min' ? -1 : 1
    const before = { min: useSectionBox.getState().min, max: useSectionBox.getState().max }
    setDragging(true)
    gl.domElement.style.cursor = 'grabbing'
    const onMove = (ev: PointerEvent) => {
      const t = along(ev)
      if (t == null) return
      const st = useSectionBox.getState()
      const next = Math.round((base + sign * (t - start)) * 100) / 100
      if (side === 'min') {
        const m = [...st.min] as Vec3
        m[axis] = Math.min(next, st.max[axis] - MIN_SIZE)
        useSectionBox.setState({ min: m })
      } else {
        const m = [...st.max] as Vec3
        m[axis] = Math.max(next, st.min[axis] + MIN_SIZE)
        useSectionBox.setState({ max: m })
      }
    }
    const onEnd = (cancelled: boolean) => {
      if (cancelled) useSectionBox.setState(before)
      setDragging(false)
      gl.domElement.style.cursor = ''
    }
    trackDrag(onMove, onEnd)
  }

  const color = hover || dragging ? '#1d4ed8' : '#3b82f6'
  return (
    <group
      ref={group}
      position={center}
      quaternion={quaternion}
      onPointerDown={onPointerDown}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
        gl.domElement.style.cursor = 'grab'
      }}
      onPointerOut={() => {
        setHover(false)
        if (!dragging) gl.domElement.style.cursor = ''
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* shaft + head, pointing out of the face; a fat invisible hit area makes it easy to grab */}
      <mesh position={[0, 0.35, 0]} renderOrder={20}>
        <cylinderGeometry args={[0.07, 0.07, 0.7, 10]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
      <mesh position={[0, 0.85, 0]} renderOrder={20}>
        <coneGeometry args={[0.22, 0.4, 16]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.26, 0.26, 1.2, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  )
}
