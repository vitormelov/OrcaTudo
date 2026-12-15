import { useMemo } from 'react'
import * as THREE from 'three'
import { RoundedBox } from '@react-three/drei'
import { ghostMaterial, materialKey } from '@/modules/shared'

/*
 * Low-poly vehicles for the vagas: car, motorcycle and bicycle. Built from simple shapes,
 * lengthwise along Z with the front towards -Z (parked nose-in), wheels on the floor (y = 0).
 * Purely visual: nothing here is clicked (the vaga's floor takes the click).
 */

const noRaycast = () => null

export function Mat({ color, ghost, metal = 0, rough = 0.6, emissive }: { color: string; ghost?: boolean; metal?: number; rough?: number; emissive?: string }) {
  return (
    <meshStandardMaterial
      key={materialKey(ghost)}
      color={color}
      metalness={metal}
      roughness={rough}
      emissive={emissive ?? '#000000'}
      emissiveIntensity={emissive ? 0.6 : 0}
      {...ghostMaterial(ghost)}
    />
  )
}

const up = new THREE.Vector3(0, 1, 0)

/** A round bar from a to b (frames, forks, handlebars). */
export function Rod({ a, b, r, color, ghost, metal = 0.5 }: { a: [number, number, number]; b: [number, number, number]; r: number; color: string; ghost?: boolean; metal?: number }) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a)
    const vb = new THREE.Vector3(...b)
    const dir = vb.clone().sub(va)
    const len = dir.length()
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.normalize())
    return { pos: va.add(vb).multiplyScalar(0.5), quat, len }
  }, [a, b])
  return (
    <mesh position={pos} quaternion={quat} raycast={noRaycast}>
      <cylinderGeometry args={[r, r, len, 10]} />
      <Mat color={color} ghost={ghost} metal={metal} rough={0.35} />
    </mesh>
  )
}

/** Tire + rim, standing on the floor, axle along X. */
export function Wheel({ x = 0, z, radius, width, ghost, rim = '#cbd5e1' }: { x?: number; z: number; radius: number; width: number; ghost?: boolean; rim?: string }) {
  return (
    <group position={[x, radius, z]} rotation={[0, 0, Math.PI / 2]}>
      <mesh raycast={noRaycast}>
        <cylinderGeometry args={[radius, radius, width, 28]} />
        <Mat color="#111827" ghost={ghost} rough={0.9} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, (s * width) / 2 + s * 0.002, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[radius * 0.6, radius * 0.6, 0.01, 20]} />
          <Mat color={rim} ghost={ghost} metal={0.8} rough={0.3} />
        </mesh>
      ))}
    </group>
  )
}

/** Thin spoked wheel (bicycle), axle along X. */
function ThinWheel({ z, radius, ghost }: { z: number; radius: number; ghost?: boolean }) {
  return (
    <group position={[0, radius, z]} rotation={[0, Math.PI / 2, 0]}>
      <mesh raycast={noRaycast}>
        <torusGeometry args={[radius, 0.022, 10, 36]} />
        <Mat color="#111827" ghost={ghost} rough={0.9} />
      </mesh>
      <mesh raycast={noRaycast}>
        <torusGeometry args={[radius - 0.03, 0.008, 6, 36]} />
        <Mat color="#9ca3af" ghost={ghost} metal={0.8} rough={0.3} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} rotation={[0, 0, (i * Math.PI) / 8]} raycast={noRaycast}>
          <boxGeometry args={[0.004, (radius - 0.03) * 2, 0.004]} />
          <Mat color="#d1d5db" ghost={ghost} metal={0.8} />
        </mesh>
      ))}
    </group>
  )
}

/** Side profile of the greenhouse (windshield, roof, rear window), extruded across. */
function useCabinGeometry() {
  return useMemo(() => {
    const s = new THREE.Shape()
    // (z, y) along the car: front is -z
    s.moveTo(-0.95, 0)
    s.lineTo(-0.3, 0.5)
    s.lineTo(0.85, 0.5)
    s.lineTo(1.4, 0)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 })
    g.translate(0, 0, -0.75)
    // shape is drawn in (x=z, y): turn so the extrusion runs along X
    g.rotateY(Math.PI / 2)
    return g
  }, [])
}

export function Car({ color, ghost }: { color: string; ghost?: boolean }) {
  const cabin = useCabinGeometry()
  return (
    <group>
      {/* carroceria */}
      <RoundedBox args={[1.78, 0.62, 4.3]} radius={0.16} smoothness={3} position={[0, 0.56, 0]} raycast={noRaycast}>
        <Mat color={color} ghost={ghost} metal={0.5} rough={0.35} />
      </RoundedBox>
      {/* capô levemente mais baixo na frente */}
      <RoundedBox args={[1.7, 0.12, 1.2]} radius={0.05} smoothness={2} position={[0, 0.86, -1.45]} raycast={noRaycast}>
        <Mat color={color} ghost={ghost} metal={0.5} rough={0.35} />
      </RoundedBox>
      {/* cabine de vidro e teto */}
      <mesh geometry={cabin} position={[0, 0.86, 0.05]} raycast={noRaycast}>
        <Mat color="#1e293b" ghost={ghost} metal={0.3} rough={0.08} />
      </mesh>
      <RoundedBox args={[1.5, 0.06, 1.12]} radius={0.03} smoothness={2} position={[0, 1.38, 0.33]} raycast={noRaycast}>
        <Mat color={color} ghost={ghost} metal={0.5} rough={0.35} />
      </RoundedBox>
      {/* para-choques */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.36, s * 2.16]} raycast={noRaycast}>
          <boxGeometry args={[1.8, 0.2, 0.1]} />
          <Mat color="#27272a" ghost={ghost} rough={0.7} />
        </mesh>
      ))}
      {/* faróis e lanternas */}
      {[-0.62, 0.62].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.68, -2.16]} raycast={noRaycast}>
            <boxGeometry args={[0.4, 0.13, 0.04]} />
            <Mat color="#fef9c3" ghost={ghost} emissive="#fde68a" />
          </mesh>
          <mesh position={[x, 0.7, 2.16]} raycast={noRaycast}>
            <boxGeometry args={[0.38, 0.12, 0.04]} />
            <Mat color="#dc2626" ghost={ghost} emissive="#b91c1c" />
          </mesh>
        </group>
      ))}
      {/* grade */}
      <mesh position={[0, 0.55, -2.17]} raycast={noRaycast}>
        <boxGeometry args={[0.7, 0.14, 0.03]} />
        <Mat color="#18181b" ghost={ghost} />
      </mesh>
      {/* retrovisores */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.98, 1.0, -0.75]} raycast={noRaycast}>
          <boxGeometry args={[0.16, 0.1, 0.12]} />
          <Mat color={color} ghost={ghost} metal={0.5} rough={0.35} />
        </mesh>
      ))}
      {/* rodas */}
      {[-1.35, 1.35].flatMap((z) =>
        [-0.8, 0.8].map((x) => <Wheel key={`${x}${z}`} x={x} z={z} radius={0.33} width={0.24} ghost={ghost} />),
      )}
    </group>
  )
}

export function Motorcycle({ color, ghost }: { color: string; ghost?: boolean }) {
  const chrome = '#d4d4d8'
  return (
    <group>
      <Wheel z={-0.72} radius={0.31} width={0.12} ghost={ghost} rim="#52525b" />
      <Wheel z={0.68} radius={0.31} width={0.15} ghost={ghost} rim="#52525b" />
      {/* garfo dianteiro inclinado e guidão */}
      {[-0.07, 0.07].map((x) => (
        <Rod key={x} a={[x, 0.31, -0.72]} b={[x, 1.0, -0.5]} r={0.022} color={chrome} ghost={ghost} />
      ))}
      <Rod a={[-0.38, 1.04, -0.45]} b={[0.38, 1.04, -0.45]} r={0.016} color="#27272a" ghost={ghost} />
      {[-1, 1].map((s) => (
        <Rod key={s} a={[s * 0.3, 1.04, -0.45]} b={[s * 0.38, 1.04, -0.45]} r={0.025} color="#18181b" ghost={ghost} />
      ))}
      {/* farol */}
      <mesh position={[0, 0.92, -0.6]} raycast={noRaycast}>
        <sphereGeometry args={[0.09, 16, 12]} />
        <Mat color="#fef9c3" ghost={ghost} emissive="#fde68a" />
      </mesh>
      {/* tanque, banco e rabeta */}
      <RoundedBox args={[0.32, 0.24, 0.5]} radius={0.1} smoothness={3} position={[0, 0.86, -0.22]} raycast={noRaycast}>
        <Mat color={color} ghost={ghost} metal={0.5} rough={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.28, 0.1, 0.6]} radius={0.04} smoothness={2} position={[0, 0.84, 0.28]} raycast={noRaycast}>
        <Mat color="#18181b" ghost={ghost} rough={0.8} />
      </RoundedBox>
      <RoundedBox args={[0.22, 0.12, 0.3]} radius={0.05} smoothness={2} position={[0, 0.82, 0.68]} raycast={noRaycast}>
        <Mat color={color} ghost={ghost} metal={0.5} rough={0.3} />
      </RoundedBox>
      <mesh position={[0, 0.84, 0.84]} raycast={noRaycast}>
        <boxGeometry args={[0.12, 0.06, 0.03]} />
        <Mat color="#dc2626" ghost={ghost} emissive="#b91c1c" />
      </mesh>
      {/* motor e quadro */}
      <RoundedBox args={[0.28, 0.3, 0.38]} radius={0.05} smoothness={2} position={[0, 0.45, -0.05]} raycast={noRaycast}>
        <Mat color="#3f3f46" ghost={ghost} metal={0.6} rough={0.4} />
      </RoundedBox>
      <Rod a={[0, 0.95, -0.45]} b={[0, 0.5, 0.2]} r={0.03} color="#27272a" ghost={ghost} />
      <Rod a={[0, 0.5, 0.2]} b={[0, 0.31, 0.68]} r={0.03} color="#27272a" ghost={ghost} />
      {/* escapamento */}
      <Rod a={[0.17, 0.4, 0.05]} b={[0.19, 0.48, 0.78]} r={0.04} color={chrome} ghost={ghost} metal={0.9} />
    </group>
  )
}

export function Bicycle({ color, ghost }: { color: string; ghost?: boolean }) {
  const r = 0.34
  const rear: [number, number, number] = [0, r, 0.52]
  const front: [number, number, number] = [0, r, -0.52]
  const crank: [number, number, number] = [0, 0.3, 0.05]
  const seat: [number, number, number] = [0, 0.82, 0.18]
  const head: [number, number, number] = [0, 0.78, -0.38]
  const headLow: [number, number, number] = [0, 0.62, -0.42]
  return (
    <group>
      <ThinWheel z={0.52} radius={r} ghost={ghost} />
      <ThinWheel z={-0.52} radius={r} ghost={ghost} />
      {/* quadro em diamante */}
      <Rod a={seat} b={crank} r={0.018} color={color} ghost={ghost} />
      <Rod a={crank} b={headLow} r={0.02} color={color} ghost={ghost} />
      <Rod a={[0, 0.78, 0.16]} b={head} r={0.017} color={color} ghost={ghost} />
      <Rod a={crank} b={rear} r={0.013} color={color} ghost={ghost} />
      <Rod a={[0, 0.78, 0.16]} b={rear} r={0.013} color={color} ghost={ghost} />
      {/* garfo, mesa e guidão */}
      <Rod a={head} b={front} r={0.014} color="#71717a" ghost={ghost} />
      <Rod a={head} b={[0, 0.92, -0.42]} r={0.014} color="#71717a" ghost={ghost} />
      <Rod a={[-0.25, 0.94, -0.44]} b={[0.25, 0.94, -0.44]} r={0.012} color="#27272a" ghost={ghost} />
      {/* selim */}
      <Rod a={seat} b={[0, 0.92, 0.2]} r={0.012} color="#71717a" ghost={ghost} />
      <RoundedBox args={[0.13, 0.05, 0.25]} radius={0.02} smoothness={2} position={[0, 0.94, 0.22]} raycast={noRaycast}>
        <Mat color="#18181b" ghost={ghost} rough={0.8} />
      </RoundedBox>
      {/* coroa e pedivela */}
      <mesh position={[0.05, crank[1], crank[2]]} rotation={[0, 0, Math.PI / 2]} raycast={noRaycast}>
        <cylinderGeometry args={[0.09, 0.09, 0.01, 20]} />
        <Mat color="#a1a1aa" ghost={ghost} metal={0.8} rough={0.3} />
      </mesh>
      <Rod a={[0.07, crank[1], crank[2]]} b={[0.07, 0.14, 0.1]} r={0.01} color="#3f3f46" ghost={ghost} />
      <Rod a={[-0.07, crank[1], crank[2]]} b={[-0.07, 0.46, 0.0]} r={0.01} color="#3f3f46" ghost={ghost} />
    </group>
  )
}

/** Paraciclo: inverted U bolted to the floor, beside the bicycle. */
export function BikeRack({ ghost }: { ghost?: boolean }) {
  const c = '#9ca3af'
  return (
    <group position={[0.22, 0, 0]}>
      <Rod a={[0, 0, -0.35]} b={[0, 0.7, -0.35]} r={0.02} color={c} ghost={ghost} metal={0.8} />
      <Rod a={[0, 0, 0.35]} b={[0, 0.7, 0.35]} r={0.02} color={c} ghost={ghost} metal={0.8} />
      <Rod a={[0, 0.7, -0.35]} b={[0, 0.7, 0.35]} r={0.02} color={c} ghost={ghost} metal={0.8} />
    </group>
  )
}

/** A believable car color, fixed per vaga. */
export function carColor(seed: string) {
  const palette = ['#1d4ed8', '#b91c1c', '#e5e7eb', '#374151', '#0f766e', '#111827', '#9ca3af', '#7c2d12']
  let h = 0
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0
  return palette[Math.abs(h) % palette.length]
}
