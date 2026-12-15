import { useRef, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getSnapStep } from '@/engine/snap'
import { useEditorStore } from '@/store/editorStore'

const RANGE = 40

export function DotGrid() {
  const cameraDistance = useEditorStore((s) => s.cameraDistance)
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const step = getSnapStep(cameraDistance, 1)
  const activeY =
    levels.find((l) => l.id === activeLevelId)?.elevation ?? levels[0]?.elevation ?? 0

  const positions = useMemo(() => {
    const pts: number[] = []
    for (let x = -RANGE; x <= RANGE; x += step) {
      for (let z = -RANGE; z <= RANGE; z += step) {
        pts.push(x, 0.002, z)
      }
    }
    return new Float32Array(pts)
  }, [step])

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    return geo
  }, [positions])

  return (
    <points
      geometry={geometry}
      position={[0, activeY, 0]}
      raycast={() => null}
    >
      <pointsMaterial
        color="#1a1d23"
        size={step < 0.5 ? 0.04 : 0.055}
        sizeAttenuation
        depthWrite={false}
      />
    </points>
  )
}

export function CameraDistanceTracker() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as { target?: THREE.Vector3 } | null
  const setCameraDistance = useEditorStore((s) => s.setCameraDistance)
  const lastStep = useRef(-1)
  const origin = useMemo(() => new THREE.Vector3(0, 0, 0), [])

  useFrame(() => {
    // Distance to the orbit target (not the origin) so snap LOD follows panning.
    const ortho = camera as THREE.OrthographicCamera
    // Planta (orthographic): the distance a 50° perspective camera would need to show the same area.
    const d = ortho.isOrthographicCamera
      ? (ortho.top - ortho.bottom) / ortho.zoom / 2 / Math.tan(THREE.MathUtils.degToRad(25))
      : camera.position.distanceTo(controls?.target ?? origin)
    // Only publish meaningful changes (pick tolerances scale with it).
    if (Math.abs(d - lastStep.current) > lastStep.current * 0.05) {
      lastStep.current = d
      setCameraDistance(d)
    }
  })

  return null
}
