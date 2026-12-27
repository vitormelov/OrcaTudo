import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { DirectionalLight } from 'three'

/** The light goes with the camera, so the side being looked at is never in the dark. */
export function Headlight() {
  const ref = useRef<DirectionalLight>(null)
  useFrame(({ camera }) => {
    ref.current?.position.set(1.2, 2.5, 0).applyQuaternion(camera.quaternion).add(camera.position)
  })
  return <directionalLight ref={ref} intensity={1.5} />
}
