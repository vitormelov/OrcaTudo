import type { ReactNode } from 'react'
import { ghostMaterial, materialKey } from '@/modules/shared'

/*
 * 3D models of the installation points, close to what is sold: tomadas e interruptores 4×2,
 * quadro de distribuição, caixa d'água, bacia, split, câmeras, extintor, abrigo de hidrante…
 *
 * Local frame (the element's rotation turns it):
 *  - wall devices: back on the wall face at z = 0, sticking out to +z, centred on y = 0;
 *  - ceiling devices: top on the ceiling at y = 0, hanging down;
 *  - floor devices and tanks: bottom on the floor at y = 0.
 */

type V3 = [number, number, number]

interface MatOpts {
  metal?: number
  rough?: number
  glow?: string
  opacity?: number
}

function useMat(ghost: boolean | undefined) {
  return (color: string, o: MatOpts = {}) => (
    <meshStandardMaterial
      key={materialKey(ghost)}
      color={color}
      metalness={o.metal ?? 0}
      roughness={o.rough ?? 0.55}
      emissive={o.glow ?? '#000000'}
      emissiveIntensity={o.glow ? 0.9 : 0}
      {...ghostMaterial(ghost, o.opacity ?? 1)}
    />
  )
}

type Mat = ReturnType<typeof useMat>

const WHITE = '#f5f5f4'
const CHROME = '#d4d4d8'
const STEEL = '#c9cdd2'
const DARK = '#27272a'
const RED = '#c81e1e'
const CONCRETE = '#a8a29e'

// No environment map in the scene: strong metalness reads black, so metals stay moderate.
const ch = { metal: 0.45, rough: 0.22 }
const galv = { metal: 0.3, rough: 0.45 }

function Box({ s, p = [0, 0, 0], r, children }: { s: V3; p?: V3; r?: V3; children: ReactNode }) {
  return (
    <mesh position={p} rotation={r}>
      <boxGeometry args={s} />
      {children}
    </mesh>
  )
}

function Cyl({ r, h, p = [0, 0, 0], rot, top, seg = 24, children }: { r: number; h: number; p?: V3; rot?: V3; top?: number; seg?: number; children: ReactNode }) {
  return (
    <mesh position={p} rotation={rot}>
      <cylinderGeometry args={[top ?? r, r, h, seg]} />
      {children}
    </mesh>
  )
}

/** Cylinder lying along +z (out of the wall) */
const OUT: V3 = [Math.PI / 2, 0, 0]

/** Wall plate 4×2 (7,5 × 12 cm), the base of tomadas, interruptores, rede, TV */
function Plate({ m, children, color = WHITE }: { m: Mat; children?: ReactNode; color?: string }) {
  return (
    <group>
      <Box s={[0.075, 0.12, 0.01]} p={[0, 0, 0.005]}>
        {m(color, { rough: 0.35 })}
      </Box>
      {children}
    </group>
  )
}

/** Brazilian socket (NBR 14136): round recess with three holes */
function Socket({ m, y = 0, color = '#e7e5e4' }: { m: Mat; y?: number; color?: string }) {
  return (
    <group position={[0, y, 0.011]}>
      <Cyl r={0.021} h={0.004} rot={OUT}>
        {m(color, { rough: 0.4 })}
      </Cyl>
      {[[-0.007, 0.003], [0.007, 0.003], [0, -0.008]].map(([x, yy], i) => (
        <Cyl key={i} r={0.0025} h={0.005} p={[x, yy, 0.001]} rot={OUT} seg={8}>
          {m(DARK)}
        </Cyl>
      ))}
    </group>
  )
}

function Cabinet({ m, w, h, d, color = STEEL, door = true, children }: { m: Mat; w: number; h: number; d: number; color?: string; door?: boolean; children?: ReactNode }) {
  return (
    <group>
      <Box s={[w, h, d]} p={[0, 0, d / 2]}>
        {m(color, galv)}
      </Box>
      {door && (
        <>
          <Box s={[w - 0.03, h - 0.03, 0.006]} p={[0, 0, d + 0.003]}>
            {m(color, { metal: 0.5, rough: 0.4 })}
          </Box>
          <Box s={[0.015, 0.06, 0.015]} p={[w / 2 - 0.04, 0, d + 0.01]}>
            {m(DARK)}
          </Box>
        </>
      )}
      {children}
    </group>
  )
}

function Tank({ m, r, h, color }: { m: Mat; r: number; h: number; color: string }) {
  return (
    <group>
      <Cyl r={r * 0.82} top={r} h={h} p={[0, h / 2, 0]} seg={40}>
        {m(color, { rough: 0.45 })}
      </Cyl>
      {/* reforços horizontais */}
      {[0.3, 0.6].map((k) => (
        <mesh key={k} position={[0, h * k, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r * (0.82 + 0.18 * k) + 0.005, 0.015, 8, 40]} />
          {m(color, { rough: 0.5 })}
        </mesh>
      ))}
      <Cyl r={r + 0.03} top={r * 0.55} h={0.12} p={[0, h + 0.06, 0]} seg={40}>
        {m(color, { rough: 0.4 })}
      </Cyl>
      <Cyl r={0.025} h={0.25} p={[r * 0.85, 0.12, 0]} rot={[0, 0, Math.PI / 2]}>
        {m('#8a5a2b')}
      </Cyl>
    </group>
  )
}

function Split({ m, w }: { m: Mat; w: number }) {
  return (
    <group>
      <Box s={[w, 0.29, 0.2]} p={[0, 0, 0.1]}>
        {m(WHITE, { rough: 0.3 })}
      </Box>
      {/* frente arredondada e aleta */}
      <Cyl r={0.1} h={w} p={[0, -0.04, 0.12]} rot={[0, 0, Math.PI / 2]} seg={20}>
        {m(WHITE, { rough: 0.3 })}
      </Cyl>
      <Box s={[w * 0.85, 0.025, 0.06]} p={[0, -0.135, 0.18]} r={[-0.4, 0, 0]}>
        {m('#e4e4e7', { rough: 0.3 })}
      </Box>
      <Box s={[0.06, 0.015, 0.003]} p={[w * 0.3, 0.02, 0.222]}>
        {m('#0ea5e9', { glow: '#38bdf8' })}
      </Box>
    </group>
  )
}

function Extinguisher({ m, co2 }: { m: Mat; co2?: boolean }) {
  const h = co2 ? 0.62 : 0.48
  const r = co2 ? 0.075 : 0.07
  return (
    <group position={[0, -0.25, 0]}>
      {/* suporte */}
      <Box s={[0.06, 0.1, 0.03]} p={[0, h * 0.55, 0.015]}>
        {m(DARK)}
      </Box>
      <Cyl r={r} h={h} p={[0, h / 2 - 0.05, r + 0.03]}>
        {m(RED, { rough: 0.3 })}
      </Cyl>
      <mesh position={[0, h - 0.05, r + 0.03]}>
        <sphereGeometry args={[r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        {m(RED, { rough: 0.3 })}
      </mesh>
      <Box s={[0.03, 0.08, 0.05]} p={[0, h + 0.05, r + 0.03]}>
        {m(DARK)}
      </Box>
      <Box s={[0.012, 0.012, 0.1]} p={[0, h + 0.08, r + 0.07]}>
        {m(DARK)}
      </Box>
      {co2 ? (
        <Cyl r={0.03} top={0.012} h={0.16} p={[0.09, h * 0.45, r + 0.05]}>
          {m(DARK)}
        </Cyl>
      ) : (
        <Cyl r={0.008} h={0.3} p={[0.08, h * 0.6, r + 0.05]}>
          {m(DARK)}
        </Cyl>
      )}
      {/* placa de sinalização acima */}
      <Box s={[0.2, 0.2, 0.004]} p={[0, h + 0.5, 0.002]}>
        {m(RED, { rough: 0.4 })}
      </Box>
      <Box s={[0.08, 0.12, 0.002]} p={[0, h + 0.5, 0.005]}>
        {m('#fef3c7', { glow: '#fde68a', rough: 0.4 })}
      </Box>
    </group>
  )
}

/** One model per kind; unknown kinds fall back to a box in the system's colour. */
export function MepPointModel({ kind, color, ghost }: { kind: string; color: string; ghost?: boolean }) {
  const m = useMat(ghost)
  switch (kind) {
    // ——— Elétrica ———
    case 'tomada':
    case 'tomada_media':
      return (
        <Plate m={m}>
          <Socket m={m} />
        </Plate>
      )
    case 'tomada_alta':
      // 20 A: tomada vermelha, como as de chuveiro / ar-condicionado
      return (
        <Plate m={m}>
          <Socket m={m} color="#dc2626" />
        </Plate>
      )
    case 'interruptor':
    case 'interruptor_paralelo':
      return (
        <Plate m={m}>
          <Box s={[0.032, 0.055, 0.008]} p={[0, 0, 0.014]} r={[0.08, 0, 0]}>
            {m('#e7e5e4', { rough: 0.3 })}
          </Box>
          {kind === 'interruptor_paralelo' && (
            <Box s={[0.012, 0.003, 0.002]} p={[0, 0.02, 0.019]}>
              {m(DARK)}
            </Box>
          )}
        </Plate>
      )
    case 'ponto_luz':
      return (
        <group>
          <Cyl r={0.15} h={0.03} p={[0, -0.015, 0]} seg={40}>
            {m(WHITE, { rough: 0.3 })}
          </Cyl>
          <Cyl r={0.13} h={0.004} p={[0, -0.031, 0]} seg={40}>
            {m('#fffbeb', { glow: '#fef3c7' })}
          </Cyl>
        </group>
      )
    case 'arandela':
      return (
        <group>
          <Cyl r={0.05} h={0.02} p={[0, 0, 0.01]} rot={OUT}>
            {m(DARK, { metal: 0.6, rough: 0.3 })}
          </Cyl>
          <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <sphereGeometry args={[0.07, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
            {m('#fffbeb', { glow: '#fde68a', opacity: 0.9 })}
          </mesh>
        </group>
      )
    case 'chuveiro_eletrico':
      return (
        <group>
          <Cyl r={0.012} h={0.32} p={[0, 0, 0.16]} rot={OUT}>
            {m(WHITE)}
          </Cyl>
          <Cyl r={0.1} top={0.07} h={0.1} p={[0, -0.04, 0.34]}>
            {m(WHITE, { rough: 0.3 })}
          </Cyl>
          <Cyl r={0.095} h={0.01} p={[0, -0.095, 0.34]}>
            {m('#d4d4d8')}
          </Cyl>
        </group>
      )
    case 'quadro':
      return (
        <Cabinet m={m} w={0.42} h={0.6} d={0.11} color="#e7e5e4">
          {/* visor dos disjuntores */}
          <Box s={[0.32, 0.07, 0.004]} p={[0, 0.08, 0.119]}>
            {m('#1f2937', { opacity: 0.85 })}
          </Box>
          {[-0.12, -0.08, -0.04, 0, 0.04, 0.08, 0.12].map((x) => (
            <Box key={x} s={[0.03, 0.05, 0.004]} p={[x, 0.08, 0.122]}>
              {m(WHITE)}
            </Box>
          ))}
          <Box s={[0.12, 0.025, 0.002]} p={[0, 0.22, 0.12]}>
            {m('#facc15', { rough: 0.4 })}
          </Box>
        </Cabinet>
      )
    case 'medidor':
      return (
        <group>
          <Cabinet m={m} w={0.38} h={0.55} d={0.2} color="#9ca3af" door={false}>
            <Box s={[0.26, 0.26, 0.004]} p={[0, 0.05, 0.202]}>
              {m('#e0f2fe', { opacity: 0.45 })}
            </Box>
            <Box s={[0.16, 0.2, 0.08]} p={[0, 0.05, 0.14]}>
              {m(WHITE)}
            </Box>
          </Cabinet>
          <Cyl r={0.02} h={1} p={[0, -0.78, 0.1]}>
            {m('#3f3f46')}
          </Cyl>
        </group>
      )

    // ——— Hidráulica ———
    case 'ponto_agua':
    case 'ponto_agua_quente': {
      const pipe = kind === 'ponto_agua' ? '#8a5a2b' : '#3d9a50'
      return (
        <group>
          <Cyl r={0.016} h={0.05} p={[0, 0, 0.025]} rot={OUT}>
            {m(pipe)}
          </Cyl>
          <Cyl r={0.02} h={0.025} p={[0, 0, 0.055]} rot={OUT}>
            {m(WHITE)}
          </Cyl>
        </group>
      )
    }
    case 'registro':
      return (
        <group>
          <Cyl r={0.04} h={0.008} p={[0, 0, 0.004]} rot={OUT} seg={32}>
            {m(CHROME, ch)}
          </Cyl>
          <Cyl r={0.012} h={0.04} p={[0, 0, 0.025]} rot={OUT}>
            {m(CHROME, ch)}
          </Cyl>
          {[0, Math.PI / 2].map((a) => (
            <Box key={a} s={[0.07, 0.012, 0.012]} p={[0, 0, 0.045]} r={[0, 0, a]}>
              {m(CHROME, ch)}
            </Box>
          ))}
        </group>
      )
    case 'torneira':
      return (
        <group>
          <Cyl r={0.025} h={0.01} p={[0, 0, 0.005]} rot={OUT}>
            {m(CHROME, ch)}
          </Cyl>
          <Cyl r={0.011} h={0.14} p={[0, 0, 0.07]} rot={OUT}>
            {m(CHROME, ch)}
          </Cyl>
          <Cyl r={0.011} h={0.05} p={[0, -0.02, 0.14]}>
            {m(CHROME, ch)}
          </Cyl>
          <Box s={[0.05, 0.012, 0.012]} p={[0, 0.03, 0.05]}>
            {m(CHROME, ch)}
          </Box>
        </group>
      )
    case 'chuveiro':
      return (
        <group>
          <Cyl r={0.011} h={0.35} p={[0, 0.03, 0.17]} rot={[Math.PI / 2 - 0.2, 0, 0]}>
            {m(CHROME, ch)}
          </Cyl>
          <Cyl r={0.11} top={0.1} h={0.02} p={[0, -0.03, 0.36]} seg={40}>
            {m(CHROME, ch)}
          </Cyl>
          {/* misturador abaixo */}
          <Cyl r={0.04} h={0.01} p={[0, -0.9, 0.005]} rot={OUT}>
            {m(CHROME, ch)}
          </Cyl>
          <Box s={[0.08, 0.014, 0.02]} p={[0, -0.9, 0.025]}>
            {m(CHROME, ch)}
          </Box>
        </group>
      )
    case 'hidrometro':
      return (
        <group>
          <Box s={[0.5, 0.35, 0.02]} p={[0, 0, 0.01]}>
            {m(CONCRETE, { rough: 0.9 })}
          </Box>
          <Cyl r={0.016} h={0.46} p={[0, -0.05, 0.1]} rot={[0, 0, Math.PI / 2]}>
            {m('#8a5a2b')}
          </Cyl>
          <Cyl r={0.055} h={0.09} p={[0, -0.02, 0.1]}>
            {m('#1d4ed8', { rough: 0.35 })}
          </Cyl>
          <Cyl r={0.045} h={0.01} p={[0, 0.03, 0.1]}>
            {m('#e0f2fe', { opacity: 0.7 })}
          </Cyl>
          {[-0.14, 0.14].map((x) => (
            <Cyl key={x} r={0.022} h={0.04} p={[x, -0.05, 0.1]}>
              {m('#2563eb')}
            </Cyl>
          ))}
        </group>
      )
    case 'reservatorio':
      return <Tank m={m} r={0.72} h={0.75} color="#2563eb" />
    case 'aquecedor':
      return (
        <group>
          <Box s={[0.34, 0.55, 0.17]} p={[0, 0, 0.085]}>
            {m(WHITE, { rough: 0.3 })}
          </Box>
          <Box s={[0.08, 0.04, 0.004]} p={[0, 0.08, 0.172]}>
            {m('#0f172a', { glow: '#22d3ee' })}
          </Box>
          <Cyl r={0.05} h={0.35} p={[0, 0.45, 0.085]}>
            {m(STEEL, galv)}
          </Cyl>
        </group>
      )

    // ——— Sanitário ———
    case 'vaso':
      return (
        <group>
          {/* caixa acoplada encostada na parede */}
          <Box s={[0.38, 0.36, 0.16]} p={[0, 0.58, 0.1]}>
            {m(WHITE, { rough: 0.15 })}
          </Box>
          <Box s={[0.4, 0.03, 0.18]} p={[0, 0.775, 0.1]}>
            {m(WHITE, { rough: 0.15 })}
          </Box>
          <Cyl r={0.12} top={0.15} h={0.36} p={[0, 0.18, 0.36]} seg={28}>
            {m(WHITE, { rough: 0.15 })}
          </Cyl>
          <mesh position={[0, 0.39, 0.4]} scale={[1, 0.18, 1.25]}>
            <sphereGeometry args={[0.18, 28, 14]} />
            {m(WHITE, { rough: 0.15 })}
          </mesh>
          <mesh position={[0, 0.42, 0.42]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1.25, 1]}>
            <torusGeometry args={[0.15, 0.025, 10, 28]} />
            {m(WHITE, { rough: 0.25 })}
          </mesh>
        </group>
      )
    case 'lavatorio':
      return (
        <group>
          <Box s={[0.5, 0.14, 0.42]} p={[0, -0.07, 0.21]}>
            {m(WHITE, { rough: 0.15 })}
          </Box>
          <mesh position={[0, -0.005, 0.24]} scale={[1, 0.4, 0.75]}>
            <sphereGeometry args={[0.17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            {m('#e7e5e4', { rough: 0.15 })}
          </mesh>
          <Cyl r={0.1} top={0.07} h={0.66} p={[0, -0.47, 0.16]}>
            {m(WHITE, { rough: 0.15 })}
          </Cyl>
          <Cyl r={0.012} h={0.12} p={[0, 0.06, 0.06]}>
            {m(CHROME, ch)}
          </Cyl>
          <Cyl r={0.01} h={0.1} p={[0, 0.11, 0.1]} rot={OUT}>
            {m(CHROME, ch)}
          </Cyl>
        </group>
      )
    case 'pia':
      return (
        <group>
          <Cyl r={0.02} h={0.06} p={[0, 0, 0.03]} rot={OUT}>
            {m(WHITE)}
          </Cyl>
          <mesh position={[0, 0.03, 0.1]} rotation={[0, 0, Math.PI / 2]}>
            <torusGeometry args={[0.05, 0.02, 10, 20, Math.PI]} />
            {m(WHITE)}
          </mesh>
          <Cyl r={0.02} h={0.25} p={[0, 0.16, 0.15]}>
            {m(WHITE)}
          </Cyl>
        </group>
      )
    case 'ralo':
      return (
        <group>
          <Box s={[0.15, 0.008, 0.15]} p={[0, 0.004, 0]}>
            {m(CHROME, ch)}
          </Box>
          {[-0.045, -0.015, 0.015, 0.045].map((x) => (
            <Box key={x} s={[0.012, 0.004, 0.11]} p={[x, 0.009, 0]}>
              {m(DARK)}
            </Box>
          ))}
        </group>
      )
    case 'caixa_sifonada':
      return (
        <group>
          <Cyl r={0.075} h={0.008} p={[0, 0.004, 0]} seg={32}>
            {m(CHROME, ch)}
          </Cyl>
          {[0.02, 0.04, 0.06].map((r) => (
            <mesh key={r} position={[0, 0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[r - 0.004, r, 28]} />
              {m(DARK)}
            </mesh>
          ))}
        </group>
      )
    case 'caixa_inspecao':
    case 'caixa_areia':
    case 'caixa_gordura': {
      const round = kind === 'caixa_gordura'
      return (
        <group>
          <Box s={[0.75, 0.6, 0.75]} p={[0, -0.27, 0]}>
            {m(CONCRETE, { rough: 0.95 })}
          </Box>
          {round ? (
            <Cyl r={0.3} h={0.04} p={[0, 0.05, 0]} seg={36}>
              {m('#78716c', { rough: 0.9 })}
            </Cyl>
          ) : (
            <Box s={[0.62, 0.04, 0.62]} p={[0, 0.05, 0]}>
              {m('#78716c', { rough: 0.9 })}
            </Box>
          )}
          {kind === 'caixa_areia' &&
            [-0.15, -0.05, 0.05, 0.15].map((x) => (
              <Box key={x} s={[0.04, 0.01, 0.4]} p={[x, 0.075, 0]}>
                {m(DARK, galv)}
              </Box>
            ))}
          {kind === 'caixa_inspecao' &&
            [-0.2, 0.2].map((x) => (
              <Box key={x} s={[0.08, 0.012, 0.02]} p={[x, 0.075, 0]}>
                {m(DARK)}
              </Box>
            ))}
        </group>
      )
    }
    case 'fossa':
      return (
        <group>
          {[-0.95, 0.95].map((x, i) => (
            <group key={x} position={[x, 0, 0]}>
              <Cyl r={0.8} h={1.8} p={[0, -0.85, 0]} seg={36}>
                {m(CONCRETE, { rough: 0.95, opacity: 0.85 })}
              </Cyl>
              <Cyl r={0.3} h={0.06} p={[0, 0.08, 0]} seg={28}>
                {m('#78716c')}
              </Cyl>
              {i === 0 && (
                <Cyl r={0.05} h={1.1} p={[0.95, -0.3, 0]} rot={[0, 0, Math.PI / 2]}>
                  {m(WHITE)}
                </Cyl>
              )}
            </group>
          ))}
        </group>
      )

    // ——— Pluvial ———
    case 'ralo_calha':
      return (
        <mesh position={[0, 0, 0.06]}>
          <sphereGeometry args={[0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          {m('#9ca3af', { ...galv, opacity: 0.9 })}
        </mesh>
      )
    case 'cisterna':
      return <Tank m={m} r={1.05} h={1.5} color="#15803d" />

    // ——— Climatização ———
    case 'split_9':
      return <Split m={m} w={0.78} />
    case 'split_12':
      return <Split m={m} w={0.85} />
    case 'split_18':
      return <Split m={m} w={1.0} />
    case 'split_24':
      return <Split m={m} w={1.1} />
    case 'cassete':
      return (
        <group>
          <Box s={[0.84, 0.035, 0.84]} p={[0, -0.018, 0]}>
            {m(WHITE, { rough: 0.3 })}
          </Box>
          <Box s={[0.42, 0.006, 0.42]} p={[0, -0.038, 0]}>
            {m('#e7e5e4', { rough: 0.5 })}
          </Box>
          {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => (
            <group key={a} rotation={[0, a, 0]}>
              <Box s={[0.6, 0.006, 0.07]} p={[0, -0.038, 0.32]}>
                {m(DARK)}
              </Box>
            </group>
          ))}
        </group>
      )
    case 'condensadora':
      return (
        <group>
          {[-0.3, 0.3].map((x) => (
            <Box key={x} s={[0.04, 0.04, 0.4]} p={[x, 0.02, 0.2]}>
              {m(DARK, galv)}
            </Box>
          ))}
          <Box s={[0.8, 0.55, 0.3]} p={[0, 0.32, 0.2]}>
            {m('#e7e5e4', { rough: 0.4 })}
          </Box>
          <Cyl r={0.21} h={0.01} p={[-0.12, 0.32, 0.355]} rot={OUT} seg={36}>
            {m(DARK)}
          </Cyl>
          {[0.07, 0.13, 0.19].map((r) => (
            <mesh key={r} position={[-0.12, 0.32, 0.362]}>
              <torusGeometry args={[r, 0.004, 6, 36]} />
              {m('#9ca3af', galv)}
            </mesh>
          ))}
        </group>
      )
    case 'exaustor':
      return (
        <group>
          <Box s={[0.22, 0.22, 0.02]} p={[0, 0, 0.01]}>
            {m(WHITE, { rough: 0.35 })}
          </Box>
          {[-0.06, -0.03, 0, 0.03, 0.06].map((y) => (
            <Box key={y} s={[0.17, 0.008, 0.01]} p={[0, y, 0.022]}>
              {m('#a1a1aa')}
            </Box>
          ))}
        </group>
      )

    // ——— CFTV ———
    case 'camera_dome':
      return (
        <group>
          <Cyl r={0.065} h={0.03} p={[0, -0.015, 0]} seg={32}>
            {m(WHITE, { rough: 0.3 })}
          </Cyl>
          <mesh position={[0, -0.03, 0]} rotation={[Math.PI, 0, 0]}>
            <sphereGeometry args={[0.048, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            {m('#111827', { rough: 0.05, metal: 0.3, opacity: 0.92 })}
          </mesh>
        </group>
      )
    case 'camera_bullet':
      return (
        <group>
          <Box s={[0.06, 0.08, 0.02]} p={[0, 0, 0.01]}>
            {m(WHITE)}
          </Box>
          <Cyl r={0.012} h={0.1} p={[0, 0, 0.06]} rot={OUT}>
            {m(WHITE)}
          </Cyl>
          <group position={[0, -0.02, 0.17]} rotation={[0.35, 0, 0]}>
            <Cyl r={0.035} h={0.18} rot={OUT}>
              {m(WHITE, { rough: 0.3 })}
            </Cyl>
            <Box s={[0.09, 0.006, 0.2]} p={[0, 0.042, 0.02]}>
              {m(WHITE, { rough: 0.3 })}
            </Box>
            <Cyl r={0.025} h={0.006} p={[0, 0, 0.092]} rot={OUT}>
              {m('#111827', { rough: 0.05 })}
            </Cyl>
          </group>
        </group>
      )
    case 'nvr':
    case 'amplificador': {
      const w = kind === 'nvr' ? 0.38 : 0.43
      return (
        <group>
          {/* prateleira */}
          <Box s={[w + 0.08, 0.02, 0.32]} p={[0, -0.06, 0.16]}>
            {m(WHITE)}
          </Box>
          <Box s={[w, 0.09, 0.28]} p={[0, -0.005, 0.15]}>
            {m(DARK, { metal: 0.4, rough: 0.4 })}
          </Box>
          {kind === 'nvr' ? (
            [-0.1, -0.08, -0.06].map((x) => (
              <Box key={x} s={[0.006, 0.006, 0.002]} p={[x, 0.01, 0.291]}>
                {m('#22c55e', { glow: '#22c55e' })}
              </Box>
            ))
          ) : (
            <>
              {[-0.15, 0.15].map((x) => (
                <Cyl key={x} r={0.02} h={0.02} p={[x, -0.005, 0.3]} rot={OUT}>
                  {m(CHROME, ch)}
                </Cyl>
              ))}
              <Box s={[0.12, 0.03, 0.002]} p={[0, 0.005, 0.291]}>
                {m('#0f172a', { glow: '#38bdf8' })}
              </Box>
            </>
          )}
        </group>
      )
    }

    // ——— Incêndio ———
    case 'extintor_pqs':
      return <Extinguisher m={m} />
    case 'extintor_co2':
      return <Extinguisher m={m} co2 />
    case 'hidrante':
      return (
        <Cabinet m={m} w={0.75} h={0.9} d={0.25} color={RED} door={false}>
          <Box s={[0.6, 0.55, 0.004]} p={[0, -0.05, 0.252]}>
            {m('#e0f2fe', { opacity: 0.35, rough: 0.05 })}
          </Box>
          <mesh position={[0, -0.05, 0.13]}>
            <torusGeometry args={[0.18, 0.045, 10, 30]} />
            {m('#f5f5f4', { rough: 0.6 })}
          </mesh>
          <Box s={[0.5, 0.08, 0.004]} p={[0, 0.34, 0.252]}>
            {m(WHITE)}
          </Box>
        </Cabinet>
      )
    case 'sprinkler':
      return (
        <group>
          <Cyl r={0.025} h={0.01} p={[0, -0.005, 0]}>
            {m(CHROME, ch)}
          </Cyl>
          <Cyl r={0.01} top={0.012} h={0.045} p={[0, -0.03, 0]}>
            {m('#b45309', { metal: 0.4, rough: 0.35 })}
          </Cyl>
          <Cyl r={0.004} h={0.018} p={[0, -0.055, 0]} seg={8}>
            {m('#ef4444', { glow: '#ef4444', opacity: 0.9 })}
          </Cyl>
          <Cyl r={0.022} h={0.003} p={[0, -0.067, 0]}>
            {m('#b45309', { metal: 0.4, rough: 0.35 })}
          </Cyl>
        </group>
      )
    case 'detector':
      return (
        <group>
          <Cyl r={0.055} top={0.045} h={0.045} p={[0, -0.0225, 0]} seg={32}>
            {m(WHITE, { rough: 0.35 })}
          </Cyl>
          <Cyl r={0.004} h={0.003} p={[0.025, -0.046, 0]} seg={8}>
            {m('#ef4444', { glow: '#ef4444' })}
          </Cyl>
        </group>
      )
    case 'acionador':
      return (
        <group>
          <Box s={[0.09, 0.09, 0.05]} p={[0, 0, 0.025]}>
            {m(RED, { rough: 0.35 })}
          </Box>
          <Box s={[0.05, 0.05, 0.004]} p={[0, 0, 0.052]}>
            {m(WHITE)}
          </Box>
          <Cyl r={0.045} h={0.06} p={[0, 0.17, 0.03]} rot={OUT}>
            {m(RED, { rough: 0.35 })}
          </Cyl>
        </group>
      )
    case 'luz_emergencia':
      return (
        <group>
          <Box s={[0.3, 0.07, 0.05]} p={[0, 0, 0.025]}>
            {m(WHITE, { rough: 0.35 })}
          </Box>
          {[-0.09, 0.09].map((x) => (
            <Cyl key={x} r={0.035} h={0.04} p={[x, -0.02, 0.07]} rot={[Math.PI / 2 + 0.4, 0, 0]}>
              {m('#fffbeb', { glow: '#fef9c3' })}
            </Cyl>
          ))}
        </group>
      )
    case 'placa':
      return (
        <group>
          <Box s={[0.32, 0.16, 0.004]} p={[0, 0, 0.002]}>
            {m('#16a34a', { glow: '#14532d' })}
          </Box>
          <Box s={[0.12, 0.03, 0.002]} p={[0.04, 0, 0.005]}>
            {m(WHITE, { glow: '#ffffff' })}
          </Box>
          <Box s={[0.04, 0.1, 0.002]} p={[-0.08, 0, 0.005]}>
            {m(WHITE, { glow: '#ffffff' })}
          </Box>
        </group>
      )
    case 'central_incendio':
    case 'central_alarme':
    case 'cerca': {
      const body = kind === 'central_incendio' ? '#b91c1c' : kind === 'cerca' ? '#52525b' : WHITE
      return (
        <group>
          <Box s={[0.3, 0.38, 0.09]} p={[0, 0, 0.045]}>
            {m(body, { rough: 0.35 })}
          </Box>
          <Box s={[0.16, 0.06, 0.004]} p={[0, 0.1, 0.092]}>
            {m('#0f172a', { glow: '#22d3ee' })}
          </Box>
          {[-0.05, 0, 0.05].flatMap((x) =>
            [-0.02, -0.06, -0.1].map((y) => (
              <Box key={`${x}${y}`} s={[0.03, 0.025, 0.006]} p={[x, y, 0.093]}>
                {m('#e4e4e7')}
              </Box>
            )),
          )}
          {kind === 'cerca' && (
            <Box s={[0.2, 0.05, 0.002]} p={[0, 0.16, 0.091]}>
              {m('#facc15')}
            </Box>
          )}
        </group>
      )
    }
    case 'bomba':
      return (
        <group>
          <Box s={[1.1, 0.1, 0.45]} p={[0, 0.05, 0]}>
            {m(DARK, galv)}
          </Box>
          <Cyl r={0.17} h={0.45} p={[0.22, 0.32, 0]} rot={[0, 0, Math.PI / 2]}>
            {m('#52525b', { metal: 0.5, rough: 0.5 })}
          </Cyl>
          <Cyl r={0.2} h={0.16} p={[-0.18, 0.32, 0]} rot={[0, 0, Math.PI / 2]}>
            {m(RED, { rough: 0.35 })}
          </Cyl>
          <Cyl r={0.06} h={0.3} p={[-0.18, 0.62, 0]}>
            {m(RED, { rough: 0.35 })}
          </Cyl>
          <Cyl r={0.07} h={0.25} p={[-0.4, 0.32, 0]} rot={[0, 0, Math.PI / 2]}>
            {m(RED, { rough: 0.35 })}
          </Cyl>
        </group>
      )

    // ——— Som ———
    case 'caixa_teto':
      return (
        <group>
          <Cyl r={0.12} h={0.012} p={[0, -0.006, 0]} seg={40}>
            {m(WHITE, { rough: 0.35 })}
          </Cyl>
          <Cyl r={0.1} h={0.004} p={[0, -0.014, 0]} seg={40}>
            {m('#d4d4d8', { rough: 0.8 })}
          </Cyl>
        </group>
      )
    case 'caixa_parede':
      return (
        <group>
          <Box s={[0.06, 0.06, 0.08]} p={[0, 0, 0.04]}>
            {m(DARK)}
          </Box>
          <group position={[0, -0.02, 0.18]} rotation={[0.25, 0, 0]}>
            <Box s={[0.2, 0.3, 0.18]}>{m(DARK, { rough: 0.6 })}</Box>
            <Cyl r={0.075} h={0.006} p={[0, -0.04, 0.092]} rot={OUT}>
              {m('#3f3f46', { rough: 0.9 })}
            </Cyl>
            <Cyl r={0.025} h={0.006} p={[0, 0.09, 0.092]} rot={OUT}>
              {m('#3f3f46', { rough: 0.9 })}
            </Cyl>
          </group>
        </group>
      )
    case 'controle_volume':
      return (
        <Plate m={m}>
          <Cyl r={0.018} h={0.018} p={[0, 0, 0.019]} rot={OUT}>
            {m('#a1a1aa', ch)}
          </Cyl>
        </Plate>
      )

    // ——— Dados ———
    case 'ponto_rede':
      return (
        <Plate m={m}>
          {[0.022, -0.022].map((y) => (
            <Box key={y} s={[0.018, 0.016, 0.004]} p={[0, y, 0.011]}>
              {m(DARK)}
            </Box>
          ))}
        </Plate>
      )
    case 'ponto_tv':
      return (
        <Plate m={m}>
          <Cyl r={0.007} h={0.012} p={[0, 0, 0.016]} rot={OUT}>
            {m(CHROME, ch)}
          </Cyl>
        </Plate>
      )
    case 'wifi':
      return (
        <group>
          <Cyl r={0.1} top={0.085} h={0.035} p={[0, -0.0175, 0]} seg={36}>
            {m(WHITE, { rough: 0.3 })}
          </Cyl>
          <Cyl r={0.006} h={0.003} p={[0, -0.036, 0]} seg={10}>
            {m('#0ea5e9', { glow: '#38bdf8' })}
          </Cyl>
        </group>
      )
    case 'rack':
      return (
        <Cabinet m={m} w={0.55} h={0.62} d={0.45} color={DARK} door={false}>
          <Box s={[0.48, 0.55, 0.006]} p={[0, 0, 0.453]}>
            {m('#111827', { opacity: 0.55, rough: 0.05 })}
          </Box>
          {[0.15, 0.05, -0.05].map((y) => (
            <Box key={y} s={[0.44, 0.04, 0.02]} p={[0, y, 0.43]}>
              {m(y > 0.1 ? '#e4e4e7' : '#1f2937', { metal: 0.3 })}
            </Box>
          ))}
          {[-0.15, -0.1, -0.05, 0, 0.05].map((x) => (
            <Box key={x} s={[0.006, 0.006, 0.002]} p={[x, 0.05, 0.442]}>
              {m('#22c55e', { glow: '#22c55e' })}
            </Box>
          ))}
        </Cabinet>
      )

    // ——— SPDA ———
    case 'captor':
      return (
        <group>
          <Box s={[0.2, 0.01, 0.2]} p={[0, 0.005, 0]}>
            {m(STEEL, galv)}
          </Box>
          <Cyl r={0.025} h={2} p={[0, 1, 0]}>
            {m(STEEL, galv)}
          </Cyl>
          <Cyl r={0.001} top={0.02} h={0.25} p={[0, 2.12, 0]} seg={12}>
            {m('#b87333', { metal: 0.45, rough: 0.35 })}
          </Cyl>
          {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((a) => (
            <group key={a} rotation={[0, a, 0]}>
              <Cyl r={0.004} h={0.15} p={[0.04, 2.1, 0]} rot={[0, 0, -0.5]} seg={6}>
                {m('#b87333', { metal: 0.45, rough: 0.35 })}
              </Cyl>
            </group>
          ))}
        </group>
      )
    case 'haste':
      return (
        <group>
          <Cyl r={0.15} h={0.03} p={[0, 0.015, 0]} seg={30}>
            {m('#57534e')}
          </Cyl>
          <Cyl r={0.008} h={2.4} p={[0, -1.2, 0]} seg={10}>
            {m('#b87333', { metal: 0.45, rough: 0.35 })}
          </Cyl>
        </group>
      )
    case 'bep':
      return (
        <Cabinet m={m} w={0.3} h={0.2} d={0.1} color="#e7e5e4" door={false}>
          <Box s={[0.24, 0.03, 0.01]} p={[0, 0, 0.105]}>
            {m('#b87333', { metal: 0.45, rough: 0.3 })}
          </Box>
          {[-0.09, -0.03, 0.03, 0.09].map((x) => (
            <Cyl key={x} r={0.007} h={0.012} p={[x, 0, 0.115]} rot={OUT} seg={8}>
              {m(CHROME, ch)}
            </Cyl>
          ))}
        </Cabinet>
      )

    // ——— Gás ———
    case 'ponto_gas':
      return (
        <group>
          <Cyl r={0.011} h={0.08} p={[0, 0, 0.04]} rot={OUT}>
            {m('#c27a3e', { metal: 0.4, rough: 0.35 })}
          </Cyl>
          <Box s={[0.03, 0.03, 0.03]} p={[0, 0, 0.09]}>
            {m('#b45309', { metal: 0.4, rough: 0.35 })}
          </Box>
          <Box s={[0.09, 0.014, 0.01]} p={[0.03, 0, 0.11]}>
            {m('#facc15', { rough: 0.35 })}
          </Box>
        </group>
      )
    case 'abrigo_glp':
      return (
        <group>
          <Box s={[1.3, 1.7, 0.7]} p={[0, 0.85, 0.35]}>
            {m(CONCRETE, { rough: 0.95 })}
          </Box>
          {[-0.32, 0.32].map((x) => (
            <group key={x}>
              <Box s={[0.6, 1.45, 0.02]} p={[x, 0.82, 0.71]}>
                {m('#a1a1aa', galv)}
              </Box>
              {Array.from({ length: 9 }, (_, i) => (
                <Box key={i} s={[0.5, 0.025, 0.03]} p={[x, 0.3 + i * 0.13, 0.725]} r={[0.5, 0, 0]}>
                  {m('#71717a', galv)}
                </Box>
              ))}
            </group>
          ))}
          <Box s={[0.4, 0.12, 0.01]} p={[0, 1.62, 0.706]}>
            {m('#facc15')}
          </Box>
        </group>
      )
    case 'medidor_gas':
      return (
        <Cabinet m={m} w={0.45} h={0.55} d={0.3} color="#facc15" door={false}>
          <Box s={[0.32, 0.3, 0.004]} p={[0, 0.05, 0.302]}>
            {m('#e0f2fe', { opacity: 0.4 })}
          </Box>
          <Box s={[0.22, 0.22, 0.16]} p={[0, 0.05, 0.18]}>
            {m('#d4d4d8', galv)}
          </Box>
        </Cabinet>
      )

    // ——— Segurança ———
    case 'sensor':
      return (
        <group>
          <Box s={[0.065, 0.11, 0.05]} p={[0, 0, 0.025]} r={[0.3, 0, 0]}>
            {m(WHITE, { rough: 0.3 })}
          </Box>
          <Box s={[0.05, 0.04, 0.01]} p={[0, -0.02, 0.055]} r={[0.3, 0, 0]}>
            {m('#111827', { rough: 0.05, opacity: 0.9 })}
          </Box>
        </group>
      )
    case 'interfone':
      return (
        <group>
          <Box s={[0.12, 0.2, 0.03]} p={[0, 0, 0.015]}>
            {m('#a1a1aa', { metal: 0.4, rough: 0.3 })}
          </Box>
          {[-0.02, 0, 0.02].flatMap((x) =>
            [0.04, 0.06].map((y) => (
              <Cyl key={`${x}${y}`} r={0.004} h={0.004} p={[x, y, 0.031]} rot={OUT} seg={6}>
                {m(DARK)}
              </Cyl>
            )),
          )}
          <Cyl r={0.015} h={0.008} p={[0, -0.04, 0.033]} rot={OUT}>
            {m('#e4e4e7', { glow: '#60a5fa' })}
          </Cyl>
        </group>
      )
    case 'acesso':
      return (
        <group>
          <Box s={[0.08, 0.13, 0.025]} p={[0, 0, 0.0125]}>
            {m(DARK, { rough: 0.3 })}
          </Box>
          <Box s={[0.05, 0.04, 0.002]} p={[0, 0.02, 0.026]}>
            {m('#0f172a', { glow: '#22c55e' })}
          </Box>
          {/* eletroímã no alto da porta */}
          <Box s={[0.25, 0.04, 0.05]} p={[0, 0.95, 0.025]}>
            {m(STEEL, galv)}
          </Box>
        </group>
      )
    default:
      return (
        <Box s={[0.12, 0.12, 0.06]} p={[0, 0, 0.03]}>
          {m(color)}
        </Box>
      )
  }
}
