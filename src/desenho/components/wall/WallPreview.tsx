import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { SurfaceMaterial, type SurfaceKind } from '@/modules/appearance'
import { faceSlabs, finishColor, FinishSlab, normalizeFinishes, TrimSlab } from '@/modules/finishes'
import { trimDepth, WALL_FACES } from '@/modules/wall'
import type { WallType } from '@/modules/wall/wallTypes'
import { layoutBands } from '@/geometry/wallBands'

const LENGTH = 2.2
/** Each layer starts this much after the one under it, so what is inside shows. */
const STEP = 0.28

/** A piece of the wall turning on itself, like an item being inspected in a game. */
export function WallPreview({ wall, face, spin, peel }: { wall: WallType; face: 'a' | 'b'; spin: boolean; peel: boolean }) {
  return (
    <Canvas camera={{ position: [5, 3, 3], fov: 34, near: 0.1, far: 60 }} dpr={[1, 1.75]}>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#ffffff', '#3b4252', 0.5]} />
      <Headlight />
      <Piece wall={wall} peel={peel} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]}>
        <circleGeometry args={[1.7, 64]} />
        <meshStandardMaterial color="#2a303a" roughness={1} />
      </mesh>
      <Turntable height={wall.height} face={face} spin={spin} />
    </Canvas>
  )
}

/** The light goes with the camera, so the face being looked at is never in the dark. */
function Headlight() {
  const ref = useRef<THREE.DirectionalLight>(null)
  useFrame(({ camera }) => {
    ref.current?.position.set(1.2, 2.5, 0).applyQuaternion(camera.quaternion).add(camera.position)
  })
  return <directionalLight ref={ref} intensity={1.5} />
}

/**
 * It is the camera that goes around: the materials are mapped in world coordinates, so
 * turning the wall itself would make the tiles slide over it.
 */
function Turntable({ height, face, spin }: { height: number; face: 'a' | 'b'; spin: boolean }) {
  const camera = useThree((s) => s.camera)
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null)
  const goal = useRef<number | null>(null)

  useEffect(() => {
    const target = new THREE.Vector3(0, height / 2, 0)
    const radius = Math.hypot(height, LENGTH + 0.4) / 2 / Math.tan((17 * Math.PI) / 180) / Math.min(1, aspect)
    camera.position.sub(target).setLength(radius * 0.98).add(target)
    controls.current?.update()
  }, [camera, height, aspect])

  // Choosing a face brings it to the front.
  useEffect(() => {
    goal.current = face === 'a' ? Math.PI / 2 - 0.55 : -Math.PI / 2 - 0.55
  }, [face])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c || goal.current == null) return
    const now = c.getAzimuthalAngle()
    const d = Math.atan2(Math.sin(goal.current - now), Math.cos(goal.current - now))
    if (Math.abs(d) < 0.03) {
      goal.current = null
      return
    }
    const next = now + d * Math.min(1, dt * 6)
    const t = c.target
    const r = Math.hypot(camera.position.x - t.x, camera.position.z - t.z)
    camera.position.set(t.x + r * Math.sin(next), camera.position.y, t.z + r * Math.cos(next))
  })

  return (
    <OrbitControls
      ref={controls}
      target={[0, height / 2, 0]}
      autoRotate={spin}
      autoRotateSpeed={3}
      enablePan={false}
      minDistance={1.2}
      maxDistance={16}
      maxPolarAngle={Math.PI / 2 - 0.02}
      onStart={() => {
        goal.current = null
      }}
    />
  )
}

function Piece({ wall, peel }: { wall: WallType; peel: boolean }) {
  const { height, thickness } = wall
  const faces = useMemo(
    () => WALL_FACES.map((f) => ({ ...f, ...layoutBands(wall.bands[f.id], height) })),
    [wall.bands, height],
  )
  const from = (layer: number) => -LENGTH / 2 + (peel ? STEP * layer : 0)

  return (
    <group>
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[thickness, height, LENGTH]} />
        <SurfaceMaterial real kind={wall.material as SurfaceKind} color="#d6d3d1" />
      </mesh>
      {faces.map((f) => (
        <group key={f.id}>
          {f.bands.flatMap((b) =>
            faceSlabs(normalizeFinishes(b.layers), 'x', f.sign, thickness / 2, LENGTH, b.y1 - b.y0, (b.y0 + b.y1) / 2, 0, false).map((s, i) => {
              const z0 = from(i + 1)
              const len = LENGTH / 2 - z0
              return (
                <FinishSlab
                  key={`${b.index}-${s.layer.id}`}
                  layer={s.layer}
                  color={finishColor(s.layer, b.color)}
                  position={[s.position[0], s.position[1], z0 + len / 2]}
                  size={[s.size[0], s.size[1], len]}
                />
              )
            }),
          )}
          {f.trims.map((t, i) => {
            const depth = trimDepth(f.bands)
            // It shows as far as the longest finish next to it.
            const z0 = from(Math.max(1, ...f.bands.map((b) => normalizeFinishes(b.layers).length)))
            const len = LENGTH / 2 - z0
            // Where the finish is peeled off, the base coat goes on behind the strip.
            const coat = faceSlabs(normalizeFinishes(f.bands[0].layers).slice(0, 1), 'x', f.sign, thickness / 2, z0 - from(1), t.y1 - t.y0, (t.y0 + t.y1) / 2, (from(1) + z0) / 2, false)[0]
            return (
              <group key={i}>
              {coat && z0 - from(1) > 0.01 && (
                <FinishSlab layer={coat.layer} color={finishColor(coat.layer, f.bands[0].color)} position={coat.position} size={coat.size} />
              )}
              <TrimSlab
                kind={t.kind}
                color={t.color}
                position={[f.sign * (thickness / 2 + depth / 2), (t.y0 + t.y1) / 2, z0 + len / 2]}
                size={[depth, t.y1 - t.y0, len]}
              />
              </group>
            )
          })}
          <FaceLabel sign={f.sign} text={f.label} />
        </group>
      ))}
    </group>
  )
}

/** Name of the face on the floor in front of it (a sprite, so it always faces the camera). */
function FaceLabel({ sign, text }: { sign: 1 | -1; text: string }) {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 80
    const g = canvas.getContext('2d')!
    g.fillStyle = 'rgba(255,255,255,0.16)'
    g.beginPath()
    g.roundRect(4, 4, 248, 72, 36)
    g.fill()
    g.fillStyle = '#ffffff'
    g.font = '600 42px system-ui, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 128, 42)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [text])
  useEffect(() => () => map.dispose(), [map])
  return (
    <sprite position={[sign * 0.8, 0.12, 0]} scale={[0.58, 0.18, 1]}>
      <spriteMaterial map={map} transparent depthWrite={false} />
    </sprite>
  )
}
