import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { Line } from '@react-three/drei'
import { useEditorStore } from '@/store/editorStore'
import { loadUnderlayImage, loadUnderlayVectors } from '@/services/underlayImages'
import { useUnderlayTool } from '@/modules/underlay/tools'
import type { Underlay } from '@/types'

const loader = new THREE.TextureLoader()

type Vectors = { positions: Float32Array; colors: Uint8Array }

/** The PDF's own lines, drawn by the GPU: sharp at any zoom (like a linked PDF in Revit). */
function UnderlayLines({ u, vectors }: { u: Underlay; vectors: Vectors }) {
  const geometry = useMemo(() => {
    const n = vectors.positions.length / 4
    const w2 = u.pixelWidth / 2
    const h2 = u.pixelHeight / 2
    const m = u.metersPerPixel
    const pos = new Float32Array(n * 6)
    const col = new Float32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const p = vectors.positions
      pos[i * 6] = (p[i * 4] - w2) * m
      pos[i * 6 + 1] = 0.004
      pos[i * 6 + 2] = (p[i * 4 + 1] - h2) * m
      pos[i * 6 + 3] = (p[i * 4 + 2] - w2) * m
      pos[i * 6 + 4] = 0.004
      pos[i * 6 + 5] = (p[i * 4 + 3] - h2) * m
      let r = vectors.colors[i * 3] / 255
      let g = vectors.colors[i * 3 + 1] / 255
      let b = vectors.colors[i * 3 + 2] / 255
      // Black lines on request; very light lines (white in CAD) would vanish on the white view.
      if (u.monochrome || 0.3 * r + 0.59 * g + 0.11 * b > 0.82) r = g = b = u.monochrome ? 0.08 : 0.35
      for (const k of [0, 3]) {
        col[i * 6 + k] = r
        col[i * 6 + k + 1] = g
        col[i * 6 + k + 2] = b
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return geo
  }, [vectors, u.pixelWidth, u.pixelHeight, u.metersPerPixel, u.monochrome])
  useEffect(() => () => geometry.dispose(), [geometry])

  return (
    <lineSegments geometry={geometry} raycast={() => null} renderOrder={0}>
      <lineBasicMaterial vertexColors transparent opacity={Math.min(1, u.opacity + 0.15)} depthWrite={false} toneMapped={false} />
    </lineSegments>
  )
}

function UnderlayPlane({ u, y, selected }: { u: Underlay; y: number; selected: boolean }) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  const [missing, setMissing] = useState(false)
  const [vectors, setVectors] = useState<Vectors | null>(null)

  useEffect(() => {
    let alive = true
    if (u.vectorKey) loadUnderlayVectors(u.vectorKey).then((v) => alive && setVectors(v))
    return () => {
      alive = false
    }
  }, [u.vectorKey])

  useEffect(() => {
    let alive = true
    let tex: THREE.Texture | null = null
    loadUnderlayImage(u.imageKey).then((url) => {
      if (!alive) return
      if (!url) return setMissing(true)
      loader.load(url, (t) => {
        if (!alive) return t.dispose()
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 8
        tex = t
        setTexture(t)
      })
    })
    return () => {
      alive = false
      tex?.dispose()
    }
  }, [u.imageKey])

  const w = u.pixelWidth * u.metersPerPixel
  const h = u.pixelHeight * u.metersPerPixel
  const corners: [number, number, number][] = [
    [-w / 2, 0.002, -h / 2],
    [w / 2, 0.002, -h / 2],
    [w / 2, 0.002, h / 2],
    [-w / 2, 0.002, h / 2],
    [-w / 2, 0.002, -h / 2],
  ]
  return (
    <group position={[u.position[0], y, u.position[1]]} rotation={[0, THREE.MathUtils.degToRad(u.rotation), 0]}>
      {/* Click-through: drawing on top of the base hits the level plane, not the picture. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={-1}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial
          map={texture}
          color={texture ? '#ffffff' : missing ? '#fde2e2' : '#f1f1f1'}
          visible={!!texture || !u.vectorKey}
          transparent
          opacity={u.opacity}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {vectors && <UnderlayLines u={u} vectors={vectors} />}
      {selected && <Line points={corners} color="#2563eb" lineWidth={2} depthTest={false} renderOrder={5} />}
    </group>
  )
}

/** Bases (PDF/imagens) laid on their level. In planta only the active level's are shown. */
export function UnderlayLayer() {
  const underlays = useEditorStore((s) => s.underlays)
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const plan = useEditorStore((s) => s.viewMode === 'planta')
  const selectedId = useEditorStore((s) => s.selectedUnderlayId)
  const first = useUnderlayTool((s) => s.first)
  const activeY = levels.find((l) => l.id === activeLevelId)?.elevation ?? 0

  return (
    <group>
      {underlays.map((u) => {
        if (!u.visible) return null
        if (plan && u.levelId !== activeLevelId) return null
        const y = levels.find((l) => l.id === u.levelId)?.elevation ?? 0
        return <UnderlayPlane key={u.id} u={u} y={y} selected={u.id === selectedId} />
      })}
      {first && (
        <mesh position={[first[0], activeY + 0.02, first[1]]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null} renderOrder={6}>
          <ringGeometry args={[0.06, 0.1, 24]} />
          <meshBasicMaterial color="#f97316" depthTest={false} />
        </mesh>
      )}
    </group>
  )
}
