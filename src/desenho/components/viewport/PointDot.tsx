import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const noRaycast = () => null
const world = new THREE.Vector3()

/** Dot on a clicked point: always the same few pixels on screen, near or far. */
export function PointDot({
  position,
  color,
  radius = 3.5,
  onTop = false,
}: {
  position: [number, number, number]
  color: string
  /** In screen pixels */
  radius?: number
  /** Drawn over everything (points marked on a PDF) */
  onTop?: boolean
}) {
  const mesh = useRef<THREE.Mesh>(null)

  useFrame(({ camera, size }) => {
    const m = mesh.current
    if (!m) return
    const ortho = camera as THREE.OrthographicCamera
    let metersPerPixel: number
    if (ortho.isOrthographicCamera) metersPerPixel = (ortho.top - ortho.bottom) / ortho.zoom / size.height
    else {
      const fov = (camera as THREE.PerspectiveCamera).fov
      const dist = m.getWorldPosition(world).distanceTo(camera.position)
      metersPerPixel = (2 * dist * Math.tan(THREE.MathUtils.degToRad(fov) / 2)) / size.height
    }
    m.scale.setScalar(metersPerPixel * radius)
  })

  return (
    <mesh ref={mesh} position={position} raycast={noRaycast} renderOrder={onTop ? 6 : 0}>
      <sphereGeometry args={[1, 16, 16]} />
      <meshBasicMaterial color={color} depthTest={!onTop} />
    </mesh>
  )
}
