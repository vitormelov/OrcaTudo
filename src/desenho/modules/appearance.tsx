import * as THREE from 'three'
import { EXISTING_COLOR, structureExists } from '@/engine/existing'
import type { ElementRecord } from '@/types'
import { useEditorStore } from '@/store/editorStore'
import { ghostMaterial, materialKey } from '@/modules/shared'

/*
 * Aparência dos materiais: concrete looks like concrete, ceramic block walls like ceramic
 * blocks… Procedural textures at real size (a 39×19 cm block, 1 cm joints), projected from
 * world coordinates (triplanar), so they fit any shape and wall courses line up.
 * The colors stay available: globally ("Cores" in the view bar) or per element
 * (Aparência → "Cor (destaque)").
 */

export type SurfaceKind =
  | 'concreto'
  | 'bloco_ceramico'
  | 'bloco_concreto'
  | 'tijolo'
  | 'drywall'
  | 'drywall_ru'
  | 'bloco_gesso'
  | 'compensado'
  | 'telha_metalica'
  | 'fibrocimento'

interface Spec {
  /** Real size of one texture tile (m): width, height */
  tile: [number, number]
  draw: (g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void
}

function seeded(seed: number) {
  let x = seed
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, n: number, dark: number, light: number, alpha: number) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(dark + rnd() * (light - dark))
    g.fillStyle = `rgba(${v},${v},${v},${alpha})`
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2)
  }
}

/** Running-bond masonry: units of uw×uh (m) with joints of j (m), in a tile of tw×th (m). */
function masonry(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  rnd: () => number,
  o: { tw: number; th: number; uw: number; uh: number; j: number; mortar: string; tone: () => string; holes?: boolean },
) {
  const px = w / o.tw
  const py = h / o.th
  g.fillStyle = o.mortar
  g.fillRect(0, 0, w, h)
  speckle(g, w, h, rnd, 1500, 140, 200, 0.25)
  const mw = o.uw + o.j
  const mh = o.uh + o.j
  const rows = Math.round(o.th / mh)
  for (let r = 0; r < rows; r++) {
    const shift = r % 2 ? mw / 2 : 0
    for (let x = -mw; x < o.tw + mw; x += mw) {
      const x0 = (x + shift + o.j / 2) * px
      const y0 = (r * mh + o.j / 2) * py
      const uw = o.uw * px
      const uh = o.uh * py
      g.fillStyle = o.tone()
      g.fillRect(x0, y0, uw, uh)
      // unit texture: small grains and a soft shade at the bottom
      for (let k = 0; k < (uw * uh) / 40; k++) {
        g.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.06})`
        g.fillRect(x0 + rnd() * uw, y0 + rnd() * uh, 1 + rnd() * 1.5, 1 + rnd() * 1.5)
      }
      g.fillStyle = 'rgba(0,0,0,0.08)'
      g.fillRect(x0, y0 + uh - 2, uw, 2)
      g.fillStyle = 'rgba(255,255,255,0.08)'
      g.fillRect(x0, y0, uw, 2)
    }
  }
}

/** Gypsum boards 1,20 m wide, with the treated joints showing faintly. */
function boards(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, base: string) {
  g.fillStyle = base
  g.fillRect(0, 0, w, h)
  speckle(g, w, h, rnd, 2500, 150, 255, 0.08)
  // joint band (tape + compound) on the board edge, and screw dots along the studs (every 60 cm)
  g.fillStyle = 'rgba(255,255,255,0.35)'
  g.fillRect(0, 0, w * 0.04, h)
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(0, 0, 1.5, h)
  for (const x of [0.02, 0.5]) {
    for (let y = 0.05; y < 1; y += 0.1) {
      g.fillStyle = 'rgba(90,90,90,0.35)'
      g.beginPath()
      g.arc(x * w, y * h, 1.4, 0, Math.PI * 2)
      g.fill()
    }
  }
}

const SPECS: Record<SurfaceKind, Spec> = {
  drywall: {
    tile: [1.2, 1.2],
    draw: (g, w, h, rnd) => boards(g, w, h, rnd, '#ecebe6'),
  },
  drywall_ru: {
    // RU boards are green
    tile: [1.2, 1.2],
    draw: (g, w, h, rnd) => boards(g, w, h, rnd, '#a9c3a3'),
  },
  bloco_gesso: {
    // 66,6 × 50 cm blocks, thin glued joints, stacked in running bond
    tile: [1.334, 1.0],
    draw: (g, w, h, rnd) =>
      masonry(g, w, h, rnd, {
        tw: 1.334,
        th: 1.0,
        uw: 0.664,
        uh: 0.498,
        j: 0.003,
        mortar: '#d9d6cf',
        tone: () => {
          const v = Math.round(236 + rnd() * 10)
          return `rgb(${v},${v},${v - 4})`
        },
      }),
  },
  concreto: {
    tile: [1.2, 1.2],
    draw: (g, w, h, rnd) => {
      g.fillStyle = '#b3b0a9'
      g.fillRect(0, 0, w, h)
      // soft clouds (water marks / cement variation)
      for (let i = 0; i < 40; i++) {
        const r = 30 + rnd() * 120
        const x = rnd() * w
        const y = rnd() * h
        const grad = g.createRadialGradient(x, y, 0, x, y, r)
        const v = rnd() > 0.5 ? '255,255,255' : '60,58,55'
        grad.addColorStop(0, `rgba(${v},0.07)`)
        grad.addColorStop(1, `rgba(${v},0)`)
        g.fillStyle = grad
        g.fillRect(x - r, y - r, r * 2, r * 2)
      }
      speckle(g, w, h, rnd, 9000, 80, 220, 0.18)
      // air pores (bug holes)
      for (let i = 0; i < 160; i++) {
        g.fillStyle = `rgba(40,38,35,${0.25 + rnd() * 0.3})`
        g.beginPath()
        g.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 1.6, 0, Math.PI * 2)
        g.fill()
      }
      // faint formwork joint
      g.fillStyle = 'rgba(70,68,64,0.18)'
      g.fillRect(0, h / 2, w, 1.5)
    },
  },
  bloco_ceramico: {
    tile: [0.8, 0.8],
    draw: (g, w, h, rnd) =>
      masonry(g, w, h, rnd, {
        tw: 0.8,
        th: 0.8,
        uw: 0.39,
        uh: 0.19,
        j: 0.01,
        mortar: '#bdb5a8',
        tone: () => {
          const t = rnd()
          return `rgb(${Math.round(186 + t * 22)},${Math.round(98 + t * 18)},${Math.round(62 + t * 14)})`
        },
      }),
  },
  bloco_concreto: {
    tile: [0.8, 0.8],
    draw: (g, w, h, rnd) =>
      masonry(g, w, h, rnd, {
        tw: 0.8,
        th: 0.8,
        uw: 0.39,
        uh: 0.19,
        j: 0.01,
        mortar: '#a9a59d',
        tone: () => {
          const v = Math.round(150 + rnd() * 22)
          return `rgb(${v},${v - 2},${v - 6})`
        },
      }),
  },
  compensado: {
    // one plywood sheet 1,10 × 2,20 m: wood grain along the sheet, darker joint at the edges
    tile: [1.1, 2.2],
    draw: (g, w, h, rnd) => {
      g.fillStyle = '#c99a62'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 140; i++) {
        const x = rnd() * w
        const t = rnd()
        g.strokeStyle = t > 0.5 ? `rgba(120,78,38,${0.08 + rnd() * 0.12})` : `rgba(235,200,150,${0.1 + rnd() * 0.12})`
        g.lineWidth = 0.6 + rnd() * 2.2
        g.beginPath()
        g.moveTo(x, 0)
        for (let y = 0; y <= h; y += 24) g.lineTo(x + Math.sin(y / (40 + rnd() * 60) + i) * (2 + rnd() * 5), y)
        g.stroke()
      }
      for (let i = 0; i < 6; i++) {
        g.fillStyle = `rgba(100,62,28,${0.25 + rnd() * 0.2})`
        g.beginPath()
        g.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 4, 7 + rnd() * 10, 0, 0, Math.PI * 2)
        g.fill()
      }
      speckle(g, w, h, rnd, 3000, 90, 200, 0.12)
      // weathering towards the bottom
      const grad = g.createLinearGradient(0, h * 0.7, 0, h)
      grad.addColorStop(0, 'rgba(70,50,30,0)')
      grad.addColorStop(1, 'rgba(70,50,30,0.25)')
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
      g.fillStyle = 'rgba(60,40,20,0.55)'
      g.fillRect(0, 0, 3, h)
      g.fillRect(0, 0, w, 3)
    },
  },
  telha_metalica: {
    // trapezoidal sheet: ribs every 25 cm
    tile: [1.0, 1.0],
    draw: (g, w, h, rnd) => {
      const pitch = w / 4
      for (let i = 0; i < 4; i++) {
        const x0 = i * pitch
        const grad = g.createLinearGradient(x0, 0, x0 + pitch, 0)
        grad.addColorStop(0, '#9aa5b1')
        grad.addColorStop(0.12, '#e2e8f0')
        grad.addColorStop(0.22, '#f1f5f9')
        grad.addColorStop(0.32, '#94a3b8')
        grad.addColorStop(0.45, '#c3ccd6')
        grad.addColorStop(1, '#bcc6d0')
        g.fillStyle = grad
        g.fillRect(x0, 0, pitch, h)
      }
      speckle(g, w, h, rnd, 1500, 120, 230, 0.08)
    },
  },
  fibrocimento: {
    // corrugated cement sheet: waves of ~18 cm
    tile: [1.1, 1.1],
    draw: (g, w, h, rnd) => {
      const waves = 6
      for (let x = 0; x < w; x++) {
        const v = Math.round(165 + 35 * Math.sin((x / w) * waves * Math.PI * 2))
        g.fillStyle = `rgb(${v},${v + 2},${v - 2})`
        g.fillRect(x, 0, 1, h)
      }
      speckle(g, w, h, rnd, 6000, 90, 210, 0.14)
      for (let i = 0; i < 30; i++) {
        g.fillStyle = `rgba(60,70,50,${0.05 + rnd() * 0.08})`
        g.beginPath()
        g.arc(rnd() * w, rnd() * h, 4 + rnd() * 18, 0, Math.PI * 2)
        g.fill()
      }
    },
  },
  tijolo: {
    // brick 19 × 5,5 cm + 1 cm joints → module 20 × 6,5 cm
    tile: [0.8, 0.78],
    draw: (g, w, h, rnd) =>
      masonry(g, w, h, rnd, {
        tw: 0.8,
        th: 0.78,
        uw: 0.19,
        uh: 0.055,
        j: 0.01,
        mortar: '#c9c1b4',
        tone: () => {
          const t = rnd()
          return `rgb(${Math.round(160 + t * 40)},${Math.round(70 + t * 22)},${Math.round(48 + t * 14)})`
        },
      }),
  },
}

const cache = new Map<SurfaceKind, THREE.CanvasTexture>()

export function surfaceTexture(kind: SurfaceKind): THREE.CanvasTexture {
  const hit = cache.get(kind)
  if (hit) return hit
  const spec = SPECS[kind]
  const w = 512
  const h = Math.round((512 * spec.tile[1]) / spec.tile[0])
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  spec.draw(g, w, h, seeded(kind.length * 7919 + 17))
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  cache.set(kind, tex)
  return tex
}

/** Triplanar mapping from world coordinates: 1 texture tile = `tile` meters on any face. */
export function triplanar(tile: [number, number]) {
  return (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.triScale = { value: new THREE.Vector2(1 / tile[0], 1 / tile[1]) }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTriNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriPos;\nvarying vec3 vTriNormal;\nuniform vec2 triScale;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec3 triW = pow(abs(normalize(vTriNormal)), vec3(4.0));
          triW /= (triW.x + triW.y + triW.z);
          vec4 triX = texture2D(map, vec2(vTriPos.z, vTriPos.y) * triScale);
          vec4 triY = texture2D(map, vec2(vTriPos.x, vTriPos.z) * triScale);
          vec4 triZ = texture2D(map, vec2(vTriPos.x, vTriPos.y) * triScale);
          diffuseColor *= triX * triW.x + triY * triW.y + triZ * triW.z;
        #endif`,
      )
  }
}

/** True when the element should show its color instead of the material. */
export function showsColor(element: ElementRecord | undefined, mode: 'material' | 'cor') {
  return mode === 'cor' || element?.props.look === 'cor'
}

/** The "Aparência" field of the properties panel. */
export const lookField = {
  key: 'look',
  label: 'Aparência',
  type: 'select' as const,
  options: [
    { value: 'material', label: 'Material (concreto, bloco…)' },
    { value: 'cor', label: 'Cor (destaque)' },
  ],
}

/**
 * Material of a structural / masonry piece: its real look, or its color when the view is in
 * "Cores" or the element is highlighted.
 */
export function SurfaceMaterial({
  kind,
  element,
  color,
  ghost,
  roughness = 0.9,
  metalness = 0,
  side,
  real,
}: {
  kind: SurfaceKind
  /** Always the real material, even with the view in "Cores" */
  real?: boolean
  element?: ElementRecord
  color: string
  ghost?: boolean
  roughness?: number
  metalness?: number
  side?: THREE.Side
}) {
  const mode = useEditorStore((s) => s.appearance)
  const there = !real && !!element && structureExists(element)
  const colored = there || (!real && showsColor(element, mode))
  if (colored) {
    return (
      <meshStandardMaterial
        key={`${materialKey(ghost)}-cor`}
        color={there ? EXISTING_COLOR : color}
        roughness={roughness}
        metalness={0}
        side={side}
        {...ghostMaterial(ghost)}
      />
    )
  }
  const spec = SPECS[kind]
  return (
    <meshStandardMaterial
      key={`${materialKey(ghost)}-${kind}`}
      color="#ffffff"
      map={surfaceTexture(kind)}
      roughness={roughness}
      metalness={metalness}
      side={side}
      onBeforeCompile={triplanar(spec.tile)}
      customProgramCacheKey={() => 'triplanar'}
      {...ghostMaterial(ghost)}
    />
  )
}
