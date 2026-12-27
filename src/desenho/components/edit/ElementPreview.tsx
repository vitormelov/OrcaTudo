import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Headlight } from '@/components/builder/Headlight'
import { registry } from '@/engine/registry'
import { Roofless } from '@/modules/site/siteModels'
import { NoSiteLabels } from '@/modules/site/SiteLabel'
import type { ElementRecord } from '@/types'

const noop = () => {}
const FOV = 34

/** The element as it is being edited, with the camera going around it. */
export function ElementPreview({ element, spin, roofless }: { element: ElementRecord; spin: boolean; roofless: boolean }) {
  return (
    <Canvas camera={{ position: [3, 2.4, 5], fov: FOV, near: 0.05, far: 2000 }} dpr={[1, 1.75]}>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#ffffff', '#3b4252', 0.5]} />
      <Headlight />
      <NoSiteLabels.Provider value>
        <Roofless.Provider value={roofless}>
          <Framed element={element} spin={spin} />
        </Roofless.Provider>
      </NoSiteLabels.Provider>
    </Canvas>
  )
}

/** Drawn where it is in the model, so what it touches still fits; the camera goes to it. */
function Framed({ element, spin }: { element: ElementRecord; spin: boolean }) {
  const Render = registry.get(element.type)?.Render
  const group = useRef<THREE.Group>(null)
  const ground = useRef<THREE.Mesh>(null)
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null)
  const last = useRef<{ target: THREE.Vector3; radius: number } | null>(null)
  const camera = useThree((s) => s.camera)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))

  useEffect(() => {
    if (!group.current || !controls.current) return
    const box = new THREE.Box3().setFromObject(group.current)
    if (box.isEmpty()) return
    const target = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const radius = Math.max(0.15, size.length() / 2)
    ground.current?.position.set(target.x, box.min.y - 0.004, target.z)
    ground.current?.scale.setScalar(Math.max(0.3, Math.hypot(size.x, size.z) * 0.62))
    // Changing a color or a finish keeps the view the person chose.
    const was = last.current
    last.current = { target, radius }
    if (was && was.target.distanceTo(target) < 0.01 && Math.abs(was.radius - radius) < 0.01) return
    const from = was ? camera.position.clone().sub(controls.current.target) : new THREE.Vector3(3, 2.4, 5)
    const distance = (radius / Math.sin(((FOV / 2) * Math.PI) / 180) / Math.min(1, aspect)) * 0.92
    camera.position.copy(target).add(from.setLength(distance))
    controls.current.minDistance = radius * 0.4
    controls.current.maxDistance = distance * 3
    controls.current.target.copy(target)
    controls.current.update()
  }, [element, aspect, camera])

  return (
    <>
      <group ref={group}>{Render && <Render element={element} selected={false} onSelect={noop} />}</group>
      <mesh ref={ground} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1, 64]} />
        <meshStandardMaterial color="#2a303a" roughness={1} />
      </mesh>
      <OrbitControls ref={controls} autoRotate={spin} autoRotateSpeed={2} enablePan={false} maxPolarAngle={Math.PI / 2 - 0.02} />
    </>
  )
}
