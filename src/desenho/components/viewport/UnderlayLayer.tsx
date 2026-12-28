import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { Line } from '@react-three/drei'
import { useEditorStore } from '@/store/editorStore'
import { loadUnderlayImage, loadUnderlayVectors } from '@/services/underlayImages'
import { useUnderlayTool } from '@/modules/underlay/tools'
import type { Underlay } from '@/types'
import { SEG, type PdfVectors } from '@/utils/pdf/vectors'

const loader = new THREE.TextureLoader()

/** Lines need a hair more light or dark than the fills to stay readable on the white view. */
function lineColor(r: number, g: number, b: number, monochrome?: boolean): [number, number, number] {
  if (monochrome) return [0.08, 0.08, 0.08]
  // Very light lines (white in CAD) would vanish.
  if (0.3 * r + 0.59 * g + 0.11 * b > 0.93) return [0.35, 0.35, 0.35]
  return [r, g, b]
}

/** The PDF's own lines, fills and letters, drawn by the GPU: sharp at any zoom, like in Revit. */
function UnderlayDrawing({ u, vectors }: { u: Underlay; vectors: PdfVectors }) {
  // Kept in the page's units: changing the scale only changes the group.
  const lines = useMemo(() => {
    const p = vectors.positions
    let n = 0
    for (const k of vectors.kinds) if (k !== SEG.hidden) n++
    const pos = new Float32Array(n * 6)
    const col = new Uint8Array(n * 6)
    let o = 0
    for (let i = 0; i < vectors.kinds.length; i++) {
      if (vectors.kinds[i] === SEG.hidden) continue
      const c = lineColor(vectors.colors[i * 3] / 255, vectors.colors[i * 3 + 1] / 255, vectors.colors[i * 3 + 2] / 255, u.monochrome)
      for (const e of [0, 1]) {
        pos[o] = p[i * 4 + e * 2] - u.pixelWidth / 2
        pos[o + 2] = p[i * 4 + e * 2 + 1] - u.pixelHeight / 2
        for (let k = 0; k < 3; k++) col[o + k] = Math.round(c[k] * 255)
        o += 3
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true))
    return geo
  }, [vectors, u.pixelWidth, u.pixelHeight, u.monochrome])

  const fills = useMemo(() => {
    if (!vectors.fillIndex.length) return null
    const n = vectors.fillPositions.length / 2
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      pos[i * 3] = vectors.fillPositions[i * 2] - u.pixelWidth / 2
      pos[i * 3 + 2] = vectors.fillPositions[i * 2 + 1] - u.pixelHeight / 2
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(vectors.fillColors, 3, true))
    geo.setIndex(new THREE.BufferAttribute(vectors.fillIndex, 1))
    return geo
  }, [vectors, u.pixelWidth, u.pixelHeight])

  useEffect(() => () => lines.dispose(), [lines])
  useEffect(() => () => fills?.dispose(), [fills])

  const m = u.metersPerPixel
  return (
    <group scale={[m, 1, m]}>
      {fills && (
        <mesh geometry={fills} position={[0, 0.003, 0]} raycast={() => null} renderOrder={-1}>
          <meshBasicMaterial vertexColors transparent opacity={u.opacity} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      )}
      <lineSegments geometry={lines} position={[0, 0.004, 0]} raycast={() => null} renderOrder={0}>
        <lineBasicMaterial vertexColors transparent opacity={Math.min(1, u.opacity + 0.15)} depthWrite={false} toneMapped={false} />
      </lineSegments>
    </group>
  )
}

function UnderlayPlane({ u, y, selected }: { u: Underlay; y: number; selected: boolean }) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  const [missing, setMissing] = useState(false)
  const [vectors, setVectors] = useState<PdfVectors | null>(null)

  useEffect(() => {
    let alive = true
    if (u.vectorKey)
      loadUnderlayVectors(u.vectorKey).then((v) => {
        if (!alive) return
        setVectors(v)
        if (!v) setMissing(true)
      })
    return () => {
      alive = false
    }
  }, [u.vectorKey])

  useEffect(() => {
    let alive = true
    let tex: THREE.Texture | null = null
    if (!u.imageKey) return
    loadUnderlayImage(u.imageKey).then((url) => {
      if (!alive) return
      if (!url) return u.vectorKey ? undefined : setMissing(true)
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
  }, [u.imageKey, u.vectorKey])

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
          visible={!!texture || missing || !u.vectorKey}
          transparent
          opacity={u.opacity}
          depthWrite={false}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {vectors && <UnderlayDrawing u={u} vectors={vectors} />}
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
