import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Headlight } from '@/components/builder/Headlight'
import { LayerMaterial } from '@/modules/floor/LayerMaterial'
import { isFinish, layerDef, skirtingDef } from '@/modules/floor/layers'
import type { FloorType } from '@/modules/floor/floorTypes'

const W = 1.5
const D = 1.1
/** Thicknesses are drawn bigger than real, so a 3 mm membrane can be seen */
const SCALE = 1.8
const THINNEST = 0.012

/** A piece of the floor turning, each layer starting after the one under it. */
export function FloorPreview({ floor, spin, peel }: { floor: FloorType; spin: boolean; peel: boolean }) {
  const skirting = skirtingDef(floor.skirting)
  const step = peel ? Math.min(0.26, (W - 0.45) / Math.max(1, floor.layers.length - 1)) : 0
  let y = 0
  const layers = floor.layers.map((id, i) => {
    const def = layerDef(id)!
    const h = Math.max(THINNEST, def.thickness * SCALE)
    const x0 = -W / 2 + step * i
    const out = { def, i, y, h, x0, color: isFinish(id) ? floor.color : def.color }
    y += h
    return out
  })
  const top = y
  const last = layers[layers.length - 1]
  const wallHeight = top + 0.42

  return (
    <Canvas camera={{ position: [1.5, 1.45, 2.1], fov: 34, near: 0.05, far: 40 }} dpr={[1, 1.75]}>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#ffffff', '#3b4252', 0.5]} />
      <Headlight />
      {layers.map((l) => (
        <group key={`${l.i}-${l.def.id}`}>
          <mesh position={[(l.x0 + W / 2) / 2, l.y + l.h / 2, 0]}>
            <boxGeometry args={[W / 2 - l.x0, l.h, D]} />
            <LayerMaterial look={l.def.look} color={l.color} />
          </mesh>
          {peel && layers.length > 1 && <Badge n={l.i + 1} position={[l.x0 + step / 2, l.y + l.h + 0.07, D / 2 - 0.09]} />}
        </group>
      ))}
      {skirting && last && (
        <group>
          <mesh position={[0, wallHeight / 2, -D / 2 - 0.04]}>
            <boxGeometry args={[W, wallHeight, 0.08]} />
            <meshStandardMaterial color="#eceae5" roughness={0.95} />
          </mesh>
          <mesh position={[(last.x0 + W / 2) / 2, top + skirting.height / 2, -D / 2 + skirting.thickness / 2]}>
            <boxGeometry args={[W / 2 - last.x0, skirting.height, skirting.thickness]} />
            <meshStandardMaterial color={skirting.color} roughness={0.5} />
          </mesh>
        </group>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}>
        <circleGeometry args={[1.15, 64]} />
        <meshStandardMaterial color="#2a303a" roughness={1} />
      </mesh>
      <Fit />
      {/* The camera turns, not the piece: the materials are mapped in world coordinates. */}
      <OrbitControls
        target={[0, 0.14, 0]}
        autoRotate={spin}
        autoRotateSpeed={2.4}
        enablePan={false}
        minDistance={0.8}
        maxDistance={8}
        maxPolarAngle={Math.PI / 2 - 0.02}
      />
    </Canvas>
  )
}

/** Far enough for the whole piece, whatever the shape of the panel. */
function Fit() {
  const camera = useThree((s) => s.camera)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  useEffect(() => {
    const target = new THREE.Vector3(0, 0.14, 0)
    camera.position.sub(target).setLength(3.35 / Math.min(1, aspect)).add(target)
  }, [camera, aspect])
  return null
}

/** Number of the layer, the same as in the list. A sprite: it always faces the camera. */
function Badge({ n, position }: { n: number; position: [number, number, number] }) {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 96
    const g = canvas.getContext('2d')!
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.arc(48, 48, 44, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#14171c'
    g.font = '700 54px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(String(n), 48, 51)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [n])
  useEffect(() => () => map.dispose(), [map])
  return (
    <sprite position={position} scale={[0.085, 0.085, 1]} renderOrder={5}>
      <spriteMaterial map={map} transparent depthWrite={false} />
    </sprite>
  )
}
