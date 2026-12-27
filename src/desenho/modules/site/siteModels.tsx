import { createContext, useContext, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { Mat, Rod, Wheel } from '@/modules/site/vehicles'
import { SurfaceMaterial } from '@/modules/appearance'
import type { ElementRecord } from '@/types'
import { LayerMaterial } from '@/modules/floor/LayerMaterial'
import { GUARITA_LINTEL, GUARITA_SILL, HALF_WALL, SHED_FLOORS, SHED_WALLS, shedLayout, type ShedFloor, type ShedSpec, type ShedWall } from '@/modules/site/shed'

/*
 * Detailed canteiro models: containers (corrugated walls, steel frame, cargo doors,
 * windows, door, air conditioner) and the centrais (telheiro with a gable roof, betoneira,
 * serra de bancada, bancada de armação). Purely visual: the element's own floor/box takes
 * the click, so everything here ignores the pointer.
 */

const noRaycast = () => null
type V3 = [number, number, number]

function Box({ p, s, color, ghost, metal = 0, rough = 0.8, r }: { p: V3; s: V3; color: string; ghost?: boolean; metal?: number; rough?: number; r?: V3 }) {
  return (
    <mesh position={p} rotation={r} raycast={noRaycast}>
      <boxGeometry args={s} />
      <Mat color={color} ghost={ghost} metal={metal} rough={rough} />
    </mesh>
  )
}

const shade = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString()

// ---------------------------------------------------------------- container

export type ContainerUse = 'escritorio' | 'banheiro' | 'almoxarifado' | 'refeitorio'

/** A shipping-container module, length along X, standing on sleepers. y = 0 is the floor. */
export function ContainerModel({ length: L, depth: D, height: H, color, use, ghost }: { length: number; depth: number; height: number; color: string; use: ContainerUse; ghost?: boolean }) {
  const frame = shade(color, 0.62)
  const rib = shade(color, 0.85)
  const y0 = 0.1 // sleepers
  const h = H - y0
  const ribs = Math.floor((L - 0.4) / 0.3)
  const endRibs = Math.floor((D - 0.4) / 0.3)
  const front = D / 2 + 0.03
  const people = use !== 'almoxarifado'
  const windows = use === 'escritorio' || use === 'refeitorio' ? Math.max(1, Math.floor(L / 3.5)) : 0
  return (
    <group>
      {/* dormentes */}
      {[-1, 1].map((s) => (
        <Box key={s} p={[(s * L) / 3, y0 / 2, 0]} s={[0.2, y0, D + 0.3]} color="#6b4a2b" ghost={ghost} />
      ))}
      {/* corpo */}
      <Box p={[0, y0 + h / 2, 0]} s={[L - 0.1, h - 0.1, D - 0.06]} color={color} ghost={ghost} metal={0.3} rough={0.55} />
      {/* frisos (chapa corrugada) nos lados compridos e no fundo */}
      {!ghost &&
        Array.from({ length: ribs }, (_, i) => -L / 2 + 0.35 + i * 0.3).flatMap((x) =>
          [-1, 1].map((s) => <Box key={`${x}${s}`} p={[x, y0 + h / 2, (s * (D - 0.02)) / 2]} s={[0.13, h - 0.32, 0.04]} color={rib} metal={0.3} rough={0.55} />),
        )}
      {!ghost &&
        Array.from({ length: endRibs }, (_, i) => -D / 2 + 0.35 + i * 0.3).map((z) => (
          <Box key={z} p={[-(L - 0.02) / 2, y0 + h / 2, z]} s={[0.04, h - 0.32, 0.13]} color={rib} metal={0.3} rough={0.55} />
        ))}
      {/* estrutura: colunas de canto e longarinas */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => <Box key={`${sx}${sz}`} p={[(sx * (L - 0.16)) / 2, y0 + h / 2, (sz * (D - 0.16)) / 2]} s={[0.17, h, 0.17]} color={frame} ghost={ghost} metal={0.4} rough={0.5} />),
      )}
      {[y0 + 0.08, y0 + h - 0.08].flatMap((y) => [
        ...[-1, 1].map((sz) => <Box key={`l${y}${sz}`} p={[0, y, (sz * (D - 0.12)) / 2]} s={[L, 0.16, 0.12]} color={frame} ghost={ghost} metal={0.4} rough={0.5} />),
        ...[-1, 1].map((sx) => <Box key={`e${y}${sx}`} p={[(sx * (L - 0.12)) / 2, y, 0]} s={[0.12, 0.16, D]} color={frame} ghost={ghost} metal={0.4} rough={0.5} />),
      ])}
      {/* portas de carga na ponta +X: duas folhas com 4 barras de travamento */}
      <Box p={[L / 2 + 0.005, y0 + h / 2, 0]} s={[0.02, h - 0.3, 0.015]} color={frame} ghost={ghost} />
      {[-0.36, -0.12, 0.12, 0.36].map((f) => (
        <group key={f}>
          <Rod a={[L / 2 + 0.04, y0 + 0.25, f * D]} b={[L / 2 + 0.04, y0 + h - 0.25, f * D]} r={0.02} color="#9ca3af" ghost={ghost} metal={0.8} />
          <Box p={[L / 2 + 0.07, y0 + h * 0.45, f * D + 0.06]} s={[0.03, 0.04, 0.14]} color="#9ca3af" ghost={ghost} metal={0.8} />
        </group>
      ))}
      {/* porta de pessoas na lateral */}
      {people && (
        <group position={[L / 2 - 1.1, y0, front]}>
          <Box p={[0, 1.07, 0]} s={[0.96, 2.14, 0.03]} color="#f8fafc" ghost={ghost} rough={0.5} />
          <Box p={[0, 1.07, 0.005]} s={[0.84, 2.02, 0.03]} color="#e2e8f0" ghost={ghost} rough={0.5} />
          <Box p={[0.32, 1.05, 0.03]} s={[0.12, 0.03, 0.04]} color="#475569" ghost={ghost} metal={0.8} />
          {/* degrau */}
          <Box p={[0, -0.05, 0.3]} s={[1, 0.08, 0.5]} color="#78716c" ghost={ghost} metal={0.5} />
        </group>
      )}
      {/* janelas com grade e ar-condicionado */}
      {Array.from({ length: windows }, (_, i) => {
        const x = -L / 2 + 1 + i * 3.2
        if (x > L / 2 - 2) return null
        return (
          <group key={i} position={[x, y0 + 1.5, front]}>
            <Box p={[0, 0, 0]} s={[1.1, 1, 0.03]} color="#f8fafc" ghost={ghost} />
            <Box p={[0, 0, 0.01]} s={[0.98, 0.88, 0.03]} color="#1e3a5f" ghost={ghost} metal={0.2} rough={0.1} />
            {[-0.3, -0.1, 0.1, 0.3].map((gx) => (
              <Box key={gx} p={[gx, 0, 0.035]} s={[0.02, 0.88, 0.02]} color="#cbd5e1" ghost={ghost} metal={0.6} />
            ))}
            {i === 0 && (
              <group position={[0, 0.72, 0.12]}>
                <Box p={[0, 0, 0]} s={[0.8, 0.28, 0.22]} color="#f1f5f9" ghost={ghost} rough={0.4} />
                <Box p={[0, -0.08, 0.112]} s={[0.7, 0.04, 0.01]} color="#94a3b8" ghost={ghost} />
              </group>
            )}
          </group>
        )
      })}
      {/* banheiro: basculantes altos e respiro no teto */}
      {use === 'banheiro' &&
        [-L / 2 + 0.9, -L / 2 + 2.1].map((x) => (
          <group key={x} position={[x, y0 + h - 0.5, front]}>
            <Box p={[0, 0, 0]} s={[0.7, 0.45, 0.03]} color="#f8fafc" ghost={ghost} />
            <Box p={[0, 0, 0.01]} s={[0.6, 0.35, 0.03]} color="#cbd5e1" ghost={ghost} rough={0.2} />
          </group>
        ))}
      {use === 'banheiro' && <Rod a={[-L / 4, y0 + h, 0]} b={[-L / 4, y0 + h + 0.4, 0]} r={0.05} color="#94a3b8" ghost={ghost} metal={0.6} />}
    </group>
  )
}

// ---------------------------------------------------------------- telheiro

/** Open shed: wooden posts and beams, gable roof of fibrocimento (see-through, so the equipment shows in plan). */
export function Telheiro({ w, d, height: H, ghost }: { w: number; d: number; height: number; ghost?: boolean }) {
  const wood = '#8b6238'
  const nx = Math.max(1, Math.ceil(w / 3.5))
  const xs = Array.from({ length: nx + 1 }, (_, i) => -w / 2 + 0.08 + ((w - 0.16) * i) / nx)
  const rise = Math.min(0.7, d * 0.12)
  const half = d / 2 + 0.25
  const slope = Math.atan2(rise, half)
  const panel = Math.hypot(half, rise)
  return (
    <group>
      {xs.flatMap((x) => [-1, 1].map((s) => <Box key={`${x}${s}`} p={[x, H / 2, (s * (d - 0.16)) / 2]} s={[0.12, H, 0.12]} color={wood} ghost={ghost} />))}
      {[-1, 1].map((s) => (
        <Box key={s} p={[0, H - 0.08, (s * (d - 0.16)) / 2]} s={[w, 0.16, 0.08]} color={wood} ghost={ghost} />
      ))}
      {/* tesouras */}
      {xs.map((x) => (
        <group key={x}>
          <Box p={[x, H, 0]} s={[0.06, 0.1, d]} color={wood} ghost={ghost} />
          <Box p={[x, H + rise / 2, 0]} s={[0.06, rise, 0.08]} color={wood} ghost={ghost} />
          {[-1, 1].map((s) => (
            <Box key={s} p={[x, H + rise / 2, (s * d) / 4]} s={[0.06, 0.08, Math.hypot(d / 2, rise)]} r={[s * Math.atan2(rise, d / 2), 0, 0]} color={wood} ghost={ghost} />
          ))}
        </group>
      ))}
      {/* telhas */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, H + rise / 2 + 0.06, (s * half) / 2]} rotation={[s * slope, 0, 0]} raycast={noRaycast}>
          <boxGeometry args={[w + 0.4, 0.03, panel]} />
          <meshStandardMaterial color="#a8b0b8" roughness={0.85} transparent opacity={ghost ? 0.1 : 0.42} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* cumeeira */}
      <Box p={[0, H + rise + 0.07, 0]} s={[w + 0.4, 0.05, 0.2]} color="#8b949c" ghost={ghost} />
    </group>
  )
}

// ---------------------------------------------------------------- betoneira

function useDrumGeometry() {
  return useMemo(() => {
    const pts = [
      [0.0, -0.45], [0.32, -0.45], [0.42, -0.3], [0.45, 0.0], [0.4, 0.2], [0.26, 0.42], [0.22, 0.5], [0.2, 0.5],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    return new THREE.LatheGeometry(pts, 28)
  }, [])
}

export function Betoneira({ ghost }: { ghost?: boolean }) {
  const drum = useDrumGeometry()
  const steel = '#475569'
  return (
    <group>
      {/* chassi com rodas */}
      <Rod a={[-0.45, 0.25, -0.35]} b={[0.1, 0.75, 0]} r={0.035} color={steel} ghost={ghost} />
      <Rod a={[-0.45, 0.25, 0.35]} b={[0.1, 0.75, 0]} r={0.035} color={steel} ghost={ghost} />
      <Rod a={[0.6, 0.02, 0]} b={[0.1, 0.75, 0]} r={0.035} color={steel} ghost={ghost} />
      <Rod a={[-0.45, 0.25, -0.42]} b={[-0.45, 0.25, 0.42]} r={0.03} color={steel} ghost={ghost} />
      {[-1, 1].map((s) => (
        <group key={s} position={[-0.45, 0, s * 0.5]}>
          <Wheel z={0} radius={0.25} width={0.1} ghost={ghost} rim="#f97316" />
        </group>
      ))}
      {/* motor */}
      <Box p={[0.05, 0.62, 0.32]} s={[0.35, 0.3, 0.25]} color="#334155" ghost={ghost} metal={0.4} />
      {/* tambor inclinado com cremalheira */}
      <group position={[0.2, 1.05, 0]} rotation={[0, 0, -0.55]}>
        <mesh geometry={drum} raycast={noRaycast}>
          <Mat color="#f97316" ghost={ghost} metal={0.3} rough={0.45} />
        </mesh>
        <mesh position={[0, -0.05, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <torusGeometry args={[0.46, 0.035, 8, 32]} />
          <Mat color="#1f2937" ghost={ghost} metal={0.6} />
        </mesh>
      </group>
      {/* volante para virar o tambor */}
      <mesh position={[0.25, 0.95, -0.45]} rotation={[0, 0, 0]} raycast={noRaycast}>
        <torusGeometry args={[0.16, 0.015, 6, 20]} />
        <Mat color="#1f2937" ghost={ghost} metal={0.6} />
      </mesh>
    </group>
  )
}

/** Pallet of cement bags. */
export function CementPallet({ ghost }: { ghost?: boolean }) {
  return (
    <group>
      <Box p={[0, 0.06, 0]} s={[1.2, 0.12, 1]} color="#a47c4a" ghost={ghost} />
      {Array.from({ length: 4 }, (_, layer) =>
        [-0.3, 0.3].flatMap((x) =>
          [-0.25, 0.25].map((z) => (
            <Box
              key={`${layer}${x}${z}`}
              p={[layer % 2 ? z : x, 0.19 + layer * 0.13, layer % 2 ? x : z]}
              s={layer % 2 ? [0.48, 0.12, 0.58] : [0.58, 0.12, 0.48]}
              color={layer % 2 ? '#e7e5e4' : '#d6d3d1'}
              ghost={ghost}
              rough={0.95}
            />
          )),
        ),
      )}
    </group>
  )
}

export function WaterDrum({ ghost }: { ghost?: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.45, 0]} raycast={noRaycast}>
        <cylinderGeometry args={[0.29, 0.29, 0.9, 20]} />
        <Mat color="#1d4ed8" ghost={ghost} rough={0.5} />
      </mesh>
      {[0.25, 0.65].map((y) => (
        <mesh key={y} position={[0, y, 0]} raycast={noRaycast}>
          <torusGeometry args={[0.295, 0.015, 6, 20]} />
          <Mat color="#1e40af" ghost={ghost} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------- bancadas

/** Wooden bench, length along X, top at `top`. */
function Bench({ length: L, width: W, top, ghost, plate }: { length: number; width: number; top: number; ghost?: boolean; plate?: string }) {
  const legs = Math.max(2, Math.ceil(L / 1.6) + 1)
  return (
    <group>
      <Box p={[0, top - 0.03, 0]} s={[L, 0.06, W]} color={plate ?? '#b08155'} ghost={ghost} metal={plate ? 0.6 : 0} rough={plate ? 0.4 : 0.85} />
      {Array.from({ length: legs }, (_, i) => -L / 2 + 0.08 + ((L - 0.16) * i) / (legs - 1)).flatMap((x) =>
        [-1, 1].map((s) => <Box key={`${x}${s}`} p={[x, (top - 0.06) / 2, (s * (W - 0.12)) / 2]} s={[0.08, top - 0.06, 0.08]} color="#7c5a36" ghost={ghost} />),
      )}
      <Box p={[0, 0.25, 0]} s={[L - 0.1, 0.04, W - 0.12]} color="#7c5a36" ghost={ghost} />
    </group>
  )
}

/** Central de formas: serra circular de bancada, chapas de compensado e pontaletes. */
export function FormasSet({ w, d, ghost }: { w: number; d: number; ghost?: boolean }) {
  const L = Math.min(Math.max(1.6, w - 2.4), 3)
  return (
    <group>
      <group position={[0, 0, -d * 0.12]}>
        <Bench length={L} width={0.9} top={0.95} ghost={ghost} />
        {/* disco saindo pela mesa, com coifa vermelha */}
        <group rotation={[Math.PI / 2, 0, 0]} position={[0, 0.95, 0]}>
          <mesh raycast={noRaycast}>
            <cylinderGeometry args={[0.15, 0.15, 0.006, 28]} />
            <Mat color="#cbd5e1" ghost={ghost} metal={0.9} rough={0.2} />
          </mesh>
        </group>
        <Box p={[0, 1.1, 0]} s={[0.38, 0.12, 0.1]} color="#dc2626" ghost={ghost} />
        <Box p={[0, 0.6, 0]} s={[0.35, 0.3, 0.3]} color="#334155" ghost={ghost} metal={0.4} />
        {/* guia */}
        <Box p={[0, 0.99, 0.25]} s={[L * 0.9, 0.04, 0.03]} color="#64748b" ghost={ghost} metal={0.6} />
      </group>
      {/* pilha de chapas de compensado */}
      <group position={[-w / 2 + 1.3, 0, d / 2 - 0.85]}>
        <Box p={[0, 0.06, 0]} s={[2.2, 0.12, 1.1]} color="#8b6238" ghost={ghost} />
        {Array.from({ length: 8 }, (_, i) => (
          <Box key={i} p={[(i % 3) * 0.015, 0.135 + i * 0.022, (i % 2) * 0.015]} s={[2.2, 0.018, 1.1]} color={i % 2 ? '#d4a373' : '#c99a66'} ghost={ghost} rough={0.9} />
        ))}
      </group>
      {/* pontaletes e sarrafos */}
      <group position={[w / 2 - 1.3, 0, d / 2 - 0.7]}>
        {Array.from({ length: 3 }, (_, layer) =>
          Array.from({ length: 5 - layer }, (_, i) => (
            <Box key={`${layer}${i}`} p={[0, 0.04 + layer * 0.075, -0.3 + i * 0.08 + layer * 0.04]} s={[2.2, 0.075, 0.075]} color="#b0844f" ghost={ghost} />
          )),
        )}
      </group>
    </group>
  )
}

/** Central de armação: bancada com pinos de dobra, cavaletes com barras e estribos prontos. */
export function ArmacaoSet({ w, d, ghost }: { w: number; d: number; ghost?: boolean }) {
  const L = Math.min(w - 0.8, 6)
  const rebar = '#7c2d12'
  return (
    <group>
      <group position={[0, 0, -d * 0.15]}>
        <Bench length={L} width={0.8} top={0.95} ghost={ghost} plate="#6b7280" />
        {/* pinos de dobra e alavanca */}
        {[0.12, 0.3].map((x) => (
          <Rod key={x} a={[-L / 2 + 0.4 + x, 0.95, 0]} b={[-L / 2 + 0.4 + x, 1.05, 0]} r={0.018} color="#1f2937" ghost={ghost} metal={0.8} />
        ))}
        <Rod a={[-L / 2 + 0.5, 1.03, 0]} b={[-L / 2 + 1.4, 1.03, 0.25]} r={0.015} color="#1f2937" ghost={ghost} metal={0.8} />
        {/* barras sobre a bancada */}
        {[-0.2, -0.1, 0.1, 0.2].map((z) => (
          <Rod key={z} a={[-L / 2 + 0.7, 0.97, z]} b={[L / 2 - 0.1, 0.97, z]} r={0.008} color={rebar} ghost={ghost} metal={0.4} />
        ))}
      </group>
      {/* cavaletes com feixe de vergalhões */}
      <group position={[0, 0, d / 2 - 0.6]}>
        {[-L / 2 + 0.3, 0, L / 2 - 0.3].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <Rod a={[0, 0, -0.3]} b={[0, 0.6, 0]} r={0.025} color="#8b6238" ghost={ghost} metal={0} />
            <Rod a={[0, 0, 0.3]} b={[0, 0.6, 0]} r={0.025} color="#8b6238" ghost={ghost} metal={0} />
          </group>
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <Rod
            key={i}
            a={[-L / 2, 0.62 + Math.floor(i / 6) * 0.025, -0.08 + (i % 6) * 0.03]}
            b={[L / 2, 0.62 + Math.floor(i / 6) * 0.025, -0.08 + (i % 6) * 0.03]}
            r={0.01}
            color={rebar}
            ghost={ghost}
            metal={0.4}
          />
        ))}
      </group>
      {/* pilha de estribos prontos */}
      <group position={[w / 2 - 0.5, 0, -d / 2 + 0.5]}>
        {Array.from({ length: 8 }, (_, i) => (
          <group key={i} position={[0, 0.02 + i * 0.022, 0]} rotation={[0, i * 0.08, 0]}>
            {[[0, 0.15], [0, -0.15]].map(([x, z], k) => (
              <Box key={k} p={[x, 0, z]} s={[0.2, 0.01, 0.01]} color={rebar} ghost={ghost} metal={0.4} />
            ))}
            {[[0.1, 0], [-0.1, 0]].map(([x, z], k) => (
              <Box key={`v${k}`} p={[x, 0, z]} s={[0.01, 0.01, 0.3]} color={rebar} ghost={ghost} metal={0.4} />
            ))}
          </group>
        ))}
      </group>
    </group>
  )
}

// ---------------------------------------------------------------- barracão

/** Set in the edit dialog's preview: no roof, so the floor and the inside show. */
export const Roofless = createContext(false)

const WALL_SURFACE: Record<ShedWall, 'compensado' | 'telha_metalica' | 'bloco_ceramico'> = {
  compensado: 'compensado',
  metalica: 'telha_metalica',
  bloco: 'bloco_ceramico',
}

export function ShedFloorMaterial({ floor, ghost }: { floor: ShedFloor; ghost?: boolean }) {
  switch (floor) {
    case 'terra':
      return <LayerMaterial look="granulado" color="#a9845a" ghost={ghost} />
    case 'brita':
      return <LayerMaterial look="brita" color="#b4b0a8" ghost={ghost} />
    case 'ceramica':
      return <LayerMaterial look="ceramica" color="#ece7dc" ghost={ghost} />
    default:
      return <LayerMaterial look="argamassa" color="#b3aca0" ghost={ghost} />
  }
}

/** Floor from the ground up: under the ceramic, the contrapiso shows on the edges. */
function ShedFloorSlab({ floor, size: [w, h, d], ghost }: { floor: ShedFloor; size: V3; ghost?: boolean }) {
  const top = floor === 'ceramica' ? 0.015 : 0
  return (
    <group>
      <mesh position={[0, (h - top) / 2, 0]} raycast={noRaycast}>
        <boxGeometry args={[w, h - top, d]} />
        <ShedFloorMaterial floor={top ? 'contrapiso' : floor} ghost={ghost} />
      </mesh>
      {top > 0 && (
        <mesh position={[0, h - top / 2, 0]} raycast={noRaycast}>
          <boxGeometry args={[w, top, d]} />
          <ShedFloorMaterial floor={floor} ghost={ghost} />
        </mesh>
      )}
    </group>
  )
}

/** What is inside, by use. Drawn only where it can be seen. */
function ShedContents({ shed }: { shed: ShedSpec }) {
  const { length: L, depth: D, use } = shed
  if (L < 2 || D < 2) return null
  switch (use) {
    case 'refeitorio': {
      const n = Math.max(1, Math.floor((D - 0.6) / 1.9))
      const len = Math.min(L - 1.2, 8)
      return (
        <>
          {Array.from({ length: n }, (_, i) => (
            <group key={i} position={[0, 0, (i - (n - 1) / 2) * 1.9]}>
              <Bench length={len} width={0.75} top={0.76} />
              {[-1, 1].map((s) => (
                <group key={s} position={[0, 0, s * 0.62]}>
                  <Bench length={len} width={0.28} top={0.45} />
                </group>
              ))}
            </group>
          ))}
        </>
      )
    }
    case 'cimento': {
      const nx = Math.max(1, Math.floor((L - 0.4) / 1.4))
      const nz = Math.max(1, Math.floor((D - 1.2) / 1.2))
      return (
        <>
          {Array.from({ length: nx * nz }, (_, i) => (
            <group key={i} position={[((i % nx) - (nx - 1) / 2) * 1.4, 0, -D / 2 + 0.7 + Math.floor(i / nx) * 1.2]}>
              <CementPallet />
            </group>
          ))}
        </>
      )
    }
    case 'almoxarifado':
      return (
        <group position={[0, 0, -D / 2 + 0.4]}>
          {[0.15, 0.75, 1.35].map((y) => (
            <group key={y} position={[0, y, 0]}>
              <Box p={[0, 0, 0]} s={[L - 0.6, 0.04, 0.5]} color="#b08155" />
              {Array.from({ length: Math.floor((L - 1) / 0.8) }, (_, i) => (
                <Box key={i} p={[-L / 2 + 0.8 + i * 0.8, 0.17, 0]} s={[0.5, 0.3, 0.36]} color={i % 2 ? '#c9a26d' : '#8fa3b5'} />
              ))}
            </group>
          ))}
          {[-1, 0, 1].map((s) => (
            <Box key={s} p={[(s * (L - 0.6)) / 2, 0.9, 0]} s={[0.06, 1.8, 0.5]} color="#7c5a36" />
          ))}
        </group>
      )
    case 'escritorio':
      return (
        <group position={[-L / 2 + 1.2, 0, -D / 2 + 0.6]}>
          <Bench length={1.6} width={0.7} top={0.75} />
          <Box p={[0, 0.95, -0.1]} s={[0.5, 0.3, 0.03]} color="#0f172a" rough={0.3} />
          <Box p={[0, 0.45, 0.65]} s={[0.42, 0.06, 0.42]} color="#1f2937" />
          <Box p={[0, 0.22, 0.65]} s={[0.06, 0.44, 0.06]} color="#6b7280" metal={0.6} />
          <Box p={[0, 0.75, 0.86]} s={[0.42, 0.5, 0.05]} color="#1f2937" />
        </group>
      )
    case 'banheiro':
      return (
        <>
          {Array.from({ length: Math.max(1, Math.floor((L - 0.2) / 1.1)) }, (_, i) => (
            <group key={i} position={[-L / 2 + 0.6 + i * 1.1, 0, -D / 2 + 0.4]}>
              <Box p={[0, 0.2, 0.12]} s={[0.36, 0.4, 0.5]} color="#f8fafc" rough={0.25} />
              <Box p={[0, 0.55, -0.16]} s={[0.4, 0.35, 0.16]} color="#f1f5f9" rough={0.25} />
              <Box p={[0.55, 0.95, 0.3]} s={[0.03, 1.9, 1.2]} color="#c99a62" />
            </group>
          ))}
        </>
      )
    default:
      return null
  }
}

/**
 * Barracão built on site: floor, walls (up to the roof, half height or none) and a meia-água
 * roof of fibrocimento, higher at the front. Length along X, front = +Z.
 * The depósito de cimento has a double door and no windows.
 */
export function BarracaoModel({ shed, color, element, ghost }: { shed: ShedSpec; color: string; element?: ElementRecord; ghost?: boolean }) {
  const { length: L, depth: D, height: H, use, closure } = shed
  const roofless = useContext(Roofless)
  const { floorH: floor, wallH, rise, door, windows, highWindows } = shedLayout(shed)
  const t = SHED_WALLS[shed.wall].thickness
  const post = '#6b4a2b'
  const full = closure === 'fechado'
  const half = closure === 'meia'
  const wall = <SurfaceMaterial kind={WALL_SURFACE[shed.wall]} element={element} color={color} ghost={ghost} />
  const gable = useMemo(() => {
    const sh = new THREE.Shape()
    sh.moveTo(-D / 2, 0)
    sh.lineTo(D / 2, 0)
    sh.lineTo(D / 2, rise)
    sh.closePath()
    const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false })
    g.translate(0, 0, -t / 2)
    g.rotateY(-Math.PI / 2)
    return g
  }, [D, rise, t])
  useEffect(() => () => gable.dispose(), [gable])
  const front = D / 2 + 0.005
  const wide = door.leaves === 2
  const doorW = door.width
  const slope = Math.atan2(rise, D)
  // Posts: the corners and, where they carry the roof on their own, one every 3 m or so.
  const nx = full ? 1 : Math.max(1, Math.ceil(L / 3))
  const nz = full ? 1 : Math.max(1, Math.ceil(D / 4))
  const posts: [number, number][] = []
  for (let i = 0; i <= nx; i++)
    for (let k = 0; k <= nz; k++) if (i === 0 || i === nx || k === 0 || k === nz) posts.push([-L / 2 + (L * i) / nx, -D / 2 + (D * k) / nz])
  const roofAt = (z: number) => H + rise * (z / D + 0.5)
  const h = half ? HALF_WALL : wallH
  const gapL = door.x - doorW / 2 + L / 2
  const gapR = L / 2 - door.x - doorW / 2

  return (
    <group>
      <ShedFloorSlab floor={shed.floor} size={[L + 0.2, floor, D + 0.2]} ghost={ghost} />

      {(full || half) && (
        <>
          <mesh position={[0, floor + h / 2, -(D - t) / 2]} raycast={noRaycast}>
            <boxGeometry args={[L, h, t]} />
            {wall}
          </mesh>
          {/* frente: inteira quando fechada (a porta fica por cima); com passagem na meia parede */}
          {(full ? [[0, L]] : [[-L / 2 + gapL / 2, gapL], [L / 2 - gapR / 2, gapR]])
            .filter(([, len]) => len > 0.02)
            .map(([x, len], i) => (
              <mesh key={i} position={[x, floor + h / 2, (D - t) / 2]} raycast={noRaycast}>
                <boxGeometry args={[len, h, t]} />
                {wall}
              </mesh>
            ))}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[(s * (L - t)) / 2, floor + h / 2, 0]} raycast={noRaycast}>
              <boxGeometry args={[t, h, D - 2 * t]} />
              {wall}
            </mesh>
          ))}
        </>
      )}
      {/* travessa de arremate da meia parede */}
      {half && (
        <>
          <Box p={[0, floor + h + 0.02, -(D - t) / 2]} s={[L, 0.04, t + 0.05]} color={post} ghost={ghost} />
          {[-1, 1].map((s) => (
            <Box key={s} p={[(s * (L - t)) / 2, floor + h + 0.02, 0]} s={[t + 0.05, 0.04, D]} color={post} ghost={ghost} />
          ))}
          <Box p={[-L / 2 + gapL / 2, floor + h + 0.02, (D - t) / 2]} s={[gapL, 0.04, t + 0.05]} color={post} ghost={ghost} />
          <Box p={[L / 2 - gapR / 2, floor + h + 0.02, (D - t) / 2]} s={[gapR, 0.04, t + 0.05]} color={post} ghost={ghost} />
        </>
      )}

      {/* oitões da meia-água (mais alto na frente) */}
      {full && !roofless && (
        <>
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={gable} position={[(s * (L - t)) / 2, H, 0]} raycast={noRaycast}>
              {wall}
            </mesh>
          ))}
          <mesh position={[0, H + rise / 2, (D - t) / 2]} raycast={noRaycast}>
            <boxGeometry args={[L, rise, t]} />
            {wall}
          </mesh>
        </>
      )}

      {/* pontaletes */}
      {posts.map(([x, z]) => {
        const top = full ? H : roofAt(z)
        return <Box key={`${x},${z}`} p={[x * (1 + 0.02 / L), (floor + top) / 2, z * (1 + 0.02 / D)]} s={[0.08, top - floor, 0.08]} color={post} ghost={ghost} />
      })}
      {/* sem parede até em cima, as vigas aparecem */}
      {!full && !roofless && (
        <>
          {[-1, 1].map((s) => (
            <Box key={s} p={[0, roofAt((s * D) / 2) - 0.06, (s * D) / 2]} s={[L + 0.1, 0.12, 0.06]} color={post} ghost={ghost} />
          ))}
          {Array.from({ length: nx + 1 }, (_, i) => -L / 2 + (L * i) / nx).map((x) => (
            <Box key={x} p={[x, H + rise / 2 - 0.02, 0]} s={[0.06, 0.1, Math.hypot(D, rise)]} r={[-slope, 0, 0]} color={post} ghost={ghost} />
          ))}
        </>
      )}
      {/* mata-juntas das chapas */}
      {!ghost &&
        full &&
        shed.wall === 'compensado' &&
        Array.from({ length: Math.max(0, Math.floor(L / 1.1) - 1) }, (_, i) => -L / 2 + 1.1 * (i + 1)).flatMap((x) =>
          [-1, 1].map((s) => <Box key={`${x}${s}`} p={[x, floor + wallH / 2, s * (D / 2 + 0.012)]} s={[0.06, wallH, 0.02]} color={shade('#c99a62', 0.75)} />),
        )}

      {/* cobertura em fibrocimento, caindo para os fundos */}
      {!roofless && (
        <>
          <mesh position={[0, H + rise / 2 + 0.05, 0]} rotation={[-slope, 0, 0]} raycast={noRaycast}>
            <boxGeometry args={[L + 0.5, 0.03, Math.hypot(D, rise) + 0.5]} />
            <SurfaceMaterial kind="fibrocimento" element={element} color={shade(color, 0.78)} ghost={ghost} />
          </mesh>
          <Box p={[0, H + rise + 0.06, D / 2 + 0.26]} s={[L + 0.5, 0.15, 0.03]} color={post} ghost={ghost} />
        </>
      )}

      {!ghost && (!full || roofless) && (
        <group position={[0, floor, 0]}>
          <ShedContents shed={shed} />
        </group>
      )}

      {/* porta (dupla no almoxarifado e no depósito de cimento) */}
      {full && (
        <group position={[door.x, floor, front]}>
          <Box p={[0, 1.07, 0.01]} s={[doorW + 0.12, 2.16, 0.03]} color={post} ghost={ghost} />
          {(wide ? [-1, 1] : [0]).map((s) => (
            <group key={s} position={[(s * doorW) / 4, 1.05, 0.025]}>
              <Box p={[0, 0, 0]} s={[wide ? doorW / 2 - 0.03 : doorW - 0.06, 2.06, 0.03]} color="#8b5e34" ghost={ghost} />
              <Box p={[0, 0, 0.02]} s={[0.04, 1.9, 0.01]} r={[0, 0, wide ? s * 0.45 : 0.45]} color="#6b4a2b" ghost={ghost} />
              <Box p={[wide ? -s * (doorW / 4 - 0.1) : doorW / 2 - 0.12, 0, 0.03]} s={[0.1, 0.03, 0.03]} color="#334155" ghost={ghost} metal={0.8} />
            </group>
          ))}
        </group>
      )}
      {/* janelas com folhas de vidro */}
      {windows.map((x) => (
        <group key={x} position={[x, floor + 1.55, front]}>
          <Box p={[0, 0, 0.01]} s={[1.1, 1.0, 0.03]} color="#f1f5f9" ghost={ghost} />
          <Box p={[0, 0, 0.02]} s={[0.98, 0.88, 0.03]} color="#1e3a5f" ghost={ghost} metal={0.2} rough={0.1} />
          <Box p={[0, 0, 0.04]} s={[0.03, 0.88, 0.02]} color="#f1f5f9" ghost={ghost} />
          <Box p={[0, -0.52, 0.06]} s={[1.2, 0.04, 0.12]} color={post} ghost={ghost} />
        </group>
      ))}
      {highWindows.map((x) => (
        <group key={x} position={[x, floor + wallH - 0.45, front]}>
          <Box p={[0, 0, 0.01]} s={[0.6, 0.4, 0.03]} color="#f1f5f9" ghost={ghost} />
          <Box p={[0, 0, 0.02]} s={[0.5, 0.3, 0.03]} color="#cbd5e1" ghost={ghost} rough={0.2} />
        </group>
      ))}
      {/* depósito de cimento: placa na frente */}
      {full && use === 'cimento' && L > 3.2 && (
        <Box p={[door.x - doorW / 2 - 0.7, floor + 1.7, front + 0.02]} s={[0.9, 0.3, 0.02]} color="#f8fafc" ghost={ghost} />
      )}
    </group>
  )
}

// ---------------------------------------------------------------- guarita

/** Window pane: see-through blue glass, so the posto inside shows. */
function Glass({ p, s, ghost }: { p: V3; s: V3; ghost?: boolean }) {
  return (
    <mesh position={p} raycast={noRaycast}>
      <boxGeometry args={s} />
      {ghost ? (
        <Mat color="#7dd3fc" ghost />
      ) : (
        <meshStandardMaterial color="#9fd3ee" metalness={0.15} roughness={0.05} transparent opacity={0.32} depthWrite={false} />
      )}
    </mesh>
  )
}

/** White plate with the word in the fascia color. */
function useSignTexture(text: string, ink: string) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 96
    const g = c.getContext('2d')!
    g.fillStyle = '#f8fafc'
    g.fillRect(0, 0, c.width, c.height)
    g.strokeStyle = ink
    g.lineWidth = 8
    g.strokeRect(4, 4, c.width - 8, c.height - 8)
    g.fillStyle = ink
    g.font = 'bold 60px system-ui, Arial, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, c.width / 2, c.height / 2 + 3)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [text, ink])
  useEffect(() => () => texture.dispose(), [texture])
  return texture
}

/**
 * Guarita (portaria) built on site: concrete base with a step, compensado peitoril, glazing
 * band all around (aluminum frame), laje with beiral and colored fascia, door on the +X end,
 * passa-documentos on the front, desk and chair inside, split on the back and a light over
 * the door. Length along X, front = +Z, y = 0 is the ground.
 */
export function GuaritaModel({ shed, color, element, ghost }: { shed: ShedSpec; color: string; element?: ElementRecord; ghost?: boolean }) {
  const { length: L, depth: D, height: H } = shed
  const roofless = useContext(Roofless)
  const base = SHED_FLOORS[shed.floor].height
  const t = 0.05
  const wallH = H - base
  const sill = GUARITA_SILL // peitoril
  const head = wallH - GUARITA_LINTEL // verga
  const glassH = head - sill
  const alu = '#334155'
  const fascia = shade(color, 0.7)
  const wall = <SurfaceMaterial kind={WALL_SURFACE[shed.wall]} element={element} color={color} ghost={ghost} />
  const doorW = 0.8
  const doorZ = -D / 2 + t + 0.1 + doorW / 2 // door on the +X end, near the back
  const yMid = (a: number, b: number) => base + (a + b) / 2
  const sign = useSignTexture('PORTARIA', fascia)

  /** One glazed side, from u0 to u1 along its axis: peitoril + glass with mullions + verga. */
  const side = (key: string, u0: number, u1: number, along: 'x' | 'z', at: number) => {
    const len = u1 - u0
    if (len < 0.15) return null
    const c = (u0 + u1) / 2
    const pos = (u: number, y: number, out = 0): V3 => (along === 'x' ? [u, y, at + out] : [at + out, y, u])
    const size = (l: number, h: number, th: number): V3 => (along === 'x' ? [l, h, th] : [th, h, l])
    const n = Math.max(1, Math.round(len / 0.8))
    const sgn = Math.sign(at) || 1
    return (
      <group key={key}>
        <mesh position={pos(c, yMid(0, sill))} raycast={noRaycast}>
          <boxGeometry args={size(len, sill, t)} />
          {wall}
        </mesh>
        <mesh position={pos(c, yMid(head, wallH))} raycast={noRaycast}>
          <boxGeometry args={size(len, wallH - head, t)} />
          {wall}
        </mesh>
        <Glass p={pos(c, yMid(sill, head))} s={size(len, glassH, 0.012)} ghost={ghost} />
        {/* caixilho: travessas e montantes */}
        {[sill, head].map((y) => (
          <Box key={y} p={pos(c, base + y, sgn * 0.01)} s={size(len, 0.05, t + 0.03)} color={alu} ghost={ghost} metal={0.6} rough={0.35} />
        ))}
        {Array.from({ length: n + 1 }, (_, i) => u0 + (len * i) / n).map((u) => (
          <Box key={u} p={pos(u, yMid(sill, head), sgn * 0.01)} s={size(0.04, glassH, t + 0.02)} color={alu} ghost={ghost} metal={0.6} rough={0.35} />
        ))}
        {/* pingadeira do peitoril */}
        <Box p={pos(c, base + sill - 0.02, sgn * 0.05)} s={size(len + 0.04, 0.03, 0.1)} color="#e7e5e4" ghost={ghost} />
      </group>
    )
  }

  const xIn = L / 2 - t / 2
  const zIn = D / 2 - t / 2
  return (
    <group>
      {/* base de concreto e degrau na porta */}
      <ShedFloorSlab floor={shed.floor} size={[L + 0.3, base, D + 0.3]} ghost={ghost} />
      <Box p={[L / 2 + 0.35, base / 4, doorZ]} s={[0.4, base / 2, doorW + 0.3]} color="#a8a29e" ghost={ghost} rough={0.95} />

      {/* frente, fundos e lateral −X envidraçadas; lateral +X com a porta */}
      {side('front', -L / 2, L / 2, 'x', zIn)}
      {side('back', -L / 2, L / 2, 'x', -zIn)}
      {side('left', -D / 2 + t, D / 2 - t, 'z', -xIn)}
      {side('right', doorZ + doorW / 2 + 0.05, D / 2 - t, 'z', xIn)}
      {/* trecho de parede atrás da porta e verga sobre ela */}
      {doorZ - doorW / 2 - 0.05 > -D / 2 + t && (
        <mesh position={[xIn, yMid(0, wallH), (-D / 2 + t + doorZ - doorW / 2 - 0.05) / 2]} raycast={noRaycast}>
          <boxGeometry args={[t, wallH, doorZ - doorW / 2 - 0.05 + D / 2 - t]} />
          {wall}
        </mesh>
      )}
      <mesh position={[xIn, yMid(2.1, wallH), doorZ]} raycast={noRaycast}>
        <boxGeometry args={[t, wallH - 2.1, doorW + 0.1]} />
        {wall}
      </mesh>

      {/* porta de alumínio com visor */}
      <group position={[L / 2 + 0.005, base, doorZ]}>
        <Box p={[0, 1.05, 0]} s={[0.03, 2.1, doorW + 0.1]} color={alu} ghost={ghost} metal={0.6} rough={0.35} />
        <Box p={[0.01, 1.03, 0]} s={[0.03, 2.02, doorW - 0.04]} color={fascia} ghost={ghost} rough={0.5} />
        <Glass p={[0.03, 1.5, 0]} s={[0.012, 0.6, doorW - 0.3]} ghost={ghost} />
        <Box p={[0.045, 1.02, doorW / 2 - 0.12]} s={[0.04, 0.03, 0.14]} color="#cbd5e1" ghost={ghost} metal={0.9} rough={0.2} />
      </group>

      {/* pilares de canto */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => <Box key={`${sx}${sz}`} p={[(sx * L) / 2, yMid(0, wallH), (sz * D) / 2]} s={[0.09, wallH, 0.09]} color={alu} ghost={ghost} metal={0.5} rough={0.4} />),
      )}

      {!roofless && (
        <>
      {/* laje com beiral, platibanda colorida e placa PORTARIA */}
      <Box p={[0, H + 0.06, 0]} s={[L + 0.8, 0.12, D + 0.8]} color="#e7e5e4" ghost={ghost} rough={0.9} />
      {[-1, 1].map((s) => (
        <Box key={`fz${s}`} p={[0, H + 0.17, (s * (D + 0.8)) / 2]} s={[L + 0.84, 0.34, 0.04]} color={fascia} ghost={ghost} rough={0.6} />
      ))}
      {[-1, 1].map((s) => (
        <Box key={`fx${s}`} p={[(s * (L + 0.8)) / 2, H + 0.17, 0]} s={[0.04, 0.34, D + 0.8]} color={fascia} ghost={ghost} rough={0.6} />
      ))}
      <mesh position={[0, H + 0.17, D / 2 + 0.43]} raycast={noRaycast}>
        <boxGeometry args={[Math.min(L * 0.75, 1.5), 0.24, 0.02]} />
        {ghost ? <Mat color="#f8fafc" ghost /> : <meshStandardMaterial map={sign} roughness={0.45} />}
      </mesh>

        </>
      )}

      {/* luminária sobre a porta */}
      <group position={[L / 2 + 0.38, H - 0.02, doorZ]}>
        <Box p={[0, 0, 0]} s={[0.22, 0.05, 0.3]} color="#1f2937" ghost={ghost} metal={0.4} />
        <mesh position={[0, -0.03, 0]} raycast={noRaycast}>
          <boxGeometry args={[0.18, 0.01, 0.26]} />
          <Mat color="#fef9c3" ghost={ghost} emissive="#fde68a" />
        </mesh>
      </group>

      {/* passa-documentos: balcão externo na frente */}
      <group position={[-L / 4, base + sill, D / 2]}>
        <Box p={[0, 0.02, 0.15]} s={[0.7, 0.04, 0.3]} color="#d6d3d1" ghost={ghost} rough={0.6} />
        {[-1, 1].map((s) => (
          <Rod key={s} a={[s * 0.3, -0.25, 0.02]} b={[s * 0.3, 0, 0.27]} r={0.012} color={alu} ghost={ghost} metal={0.7} />
        ))}
      </group>

      {/* posto: bancada e cadeira */}
      {!ghost && (
        <group position={[0, base, D / 2 - t - 0.3]}>
          <Box p={[0, 0.74, 0]} s={[Math.min(L - 0.3, 1.6), 0.04, 0.5]} color="#c9a273" rough={0.7} />
          {[-1, 1].map((s) => (
            <Box key={s} p={[(s * (Math.min(L - 0.3, 1.6) - 0.06)) / 2, 0.36, 0]} s={[0.04, 0.72, 0.46]} color="#a47c4a" />
          ))}
          {/* monitor das câmeras */}
          <Box p={[L / 6, 0.95, -0.08]} s={[0.42, 0.26, 0.03]} color="#0f172a" rough={0.3} />
          <Box p={[L / 6, 0.8, -0.08]} s={[0.05, 0.1, 0.05]} color="#1f2937" />
          <group position={[-L / 8, 0, -0.55]}>
            <Box p={[0, 0.46, 0]} s={[0.42, 0.06, 0.42]} color="#111827" rough={0.8} />
            <Box p={[0, 0.75, -0.2]} s={[0.4, 0.5, 0.05]} color="#111827" rough={0.8} />
            <Rod a={[0, 0.05, 0]} b={[0, 0.44, 0]} r={0.025} color="#6b7280" metal={0.7} />
            <Box p={[0, 0.03, 0]} s={[0.5, 0.03, 0.06]} color="#374151" metal={0.5} />
            <Box p={[0, 0.03, 0]} s={[0.06, 0.03, 0.5]} color="#374151" metal={0.5} />
          </group>
        </group>
      )}

      {/* split nos fundos */}
      <group position={[-L / 2 + 0.6, base + head - 0.35, -D / 2 - 0.12]}>
        <Box p={[0, 0, 0]} s={[0.7, 0.5, 0.24]} color="#f1f5f9" ghost={ghost} rough={0.4} />
        <mesh position={[0, 0, -0.125]} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[0.17, 0.17, 0.01, 24]} />
          <Mat color="#64748b" ghost={ghost} />
        </mesh>
      </group>
    </group>
  )
}
