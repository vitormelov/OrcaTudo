import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Line } from '@react-three/drei'
import * as THREE from 'three'
import { useEditorStore } from '@/store/editorStore'

const noRaycast = () => null
const CROSS = '#2563eb'
const SNAP = '#ea580c'
const v = new THREE.Vector3()

type P = [number, number, number]
const at = (pts: [number, number][]): P[] => pts.map(([x, z]) => [x, 0, z])
const circle = (r: number, n = 24): P[] =>
  Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, 0, Math.sin((i / n) * Math.PI * 2) * r])

/** Revit-like snap glyphs, in pixels (the group is scaled so 1 unit = 1 pixel on screen). */
const GLYPH: Record<string, P[][]> = {
  endpoint: [at([[-6, -6], [6, -6], [6, 6], [-6, 6], [-6, -6]])],
  intersection: [at([[-6, -6], [6, 6]]), at([[-6, 6], [6, -6]])],
  midpoint: [at([[0, -7], [7, 5], [-7, 5], [0, -7]])],
  center: [circle(6.5)],
  nearest: [at([[-6, -6], [6, 6]]), at([[-6, 6], [6, -6]]), at([[-6, -6], [6, -6]]), at([[-6, 6], [6, 6]])],
}

/**
 * Cursor of the drawing tools: a small crosshair that keeps the same size on screen at any
 * zoom, plus the snap glyph when it locks onto a reference.
 */
export function SnapMarker({ y }: { y: number }) {
  const snapCursor = useEditorStore((s) => s.snapCursor)
  const snapKind = useEditorStore((s) => s.snapKind)
  const group = useRef<THREE.Group>(null)
  const { camera, size } = useThree()

  useFrame(() => {
    const g = group.current
    if (!g) return
    let metersPerPixel: number
    const ortho = camera as THREE.OrthographicCamera
    if (ortho.isOrthographicCamera) {
      metersPerPixel = (ortho.top - ortho.bottom) / ortho.zoom / size.height
    } else {
      const persp = camera as THREE.PerspectiveCamera
      g.getWorldPosition(v)
      const dist = v.distanceTo(camera.position)
      metersPerPixel = (2 * dist * Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2)) / size.height
    }
    g.scale.setScalar(metersPerPixel)
  })

  if (!snapCursor) return null
  const glyph = GLYPH[snapKind]
  return (
    <group ref={group} position={[snapCursor[0], y + 0.02, snapCursor[1]]}>
      <Line points={at([[-11, 0], [11, 0]])} color={CROSS} lineWidth={1.2} depthTest={false} renderOrder={10} raycast={noRaycast} />
      <Line points={at([[0, -11], [0, 11]])} color={CROSS} lineWidth={1.2} depthTest={false} renderOrder={10} raycast={noRaycast} />
      {glyph?.map((pts, i) => (
        <Line key={i} points={pts} color={SNAP} lineWidth={2} depthTest={false} renderOrder={11} raycast={noRaycast} />
      ))}
    </group>
  )
}
