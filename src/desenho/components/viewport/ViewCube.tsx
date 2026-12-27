import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useEditorStore } from '@/store/editorStore'
import { cellDirection, CUBE_FACES, cubeMatrix, directionName, type Dir } from '@/components/viewport/viewCubeGeometry'

const SIZE = 62
const CELLS = [-1, 0, 1]

/** The cube lives outside the canvas: the scene turns it and it turns the scene. */
const link: { cube: HTMLElement | null; name: HTMLElement | null; orbit: ((dx: number, dy: number) => void) | null } = {
  cube: null,
  name: null,
  orbit: null,
}

/** Inside the canvas: keeps the cube looking the way the camera does. */
export function ViewCubeSync() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const last = useRef('')

  link.orbit = (dx, dy) => {
    if (!controls || useEditorStore.getState().viewMode !== '3d') return
    const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    s.theta -= dx * 0.012
    s.phi = THREE.MathUtils.clamp(s.phi - dy * 0.012, 0.001, controls.maxPolarAngle)
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s))
    controls.update()
  }

  useFrame(() => {
    if (!link.cube) return
    camera.updateMatrixWorld()
    const css = cubeMatrix(camera.matrixWorldInverse.elements)
    // The element can be a new one (package changed) with the camera standing still.
    if (css === last.current && link.cube.style.transform) return
    last.current = css
    link.cube.style.transform = css
    if (link.name) {
      const e = camera.matrixWorld.elements
      link.name.textContent = directionName([e[8], e[9], e[10]])
    }
  })
  return null
}

/** Cube on the top corner, like Revit's: shows where you look from; click or drag to turn. */
export function ViewCube() {
  const mode = useEditorStore((s) => s.viewMode)
  const requestView = useEditorStore((s) => s.requestView)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)

  const go = (dir: Dir) => {
    // The click that ends a drag doesn't choose a face.
    if (drag.current?.moved) return
    requestView(dir)
  }

  return (
    <div
      role="group"
      aria-label="Cubo de vistas"
      className="absolute right-4 top-16 z-20 flex w-[104px] select-none flex-col items-center"
      onPointerDown={(e) => {
        if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, moved: false }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || !(e.buttons & 1)) return
        const dx = e.clientX - d.x
        const dy = e.clientY - d.y
        if (!d.moved && Math.hypot(dx, dy) < 4) return
        // Only once it is a drag: capturing on press would take the click from the face.
        if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, y: e.clientY, moved: true }
        link.orbit?.(dx, dy)
      }}
      onPointerUp={() => {
        // After the click of this release, so the keyboard and the next click work.
        setTimeout(() => {
          drag.current = null
        })
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className={`flex h-[104px] w-[104px] touch-none items-center justify-center ${mode === '3d' ? 'cursor-grab active:cursor-grabbing' : ''}`}
        style={{ perspective: 420 }}
      >
        <div
          ref={(el) => {
            link.cube = el
          }}
          className="relative"
          style={{ width: SIZE, height: SIZE, transformStyle: 'preserve-3d' }}
        >
          {CUBE_FACES.map((f) => (
            <div
              key={f.id}
              className={`absolute inset-0 grid grid-cols-[14px_1fr_14px] grid-rows-[14px_1fr_14px] border border-slate-400 ${f.id === 'top' ? 'bg-white' : 'bg-slate-100'}`}
              style={{ transform: `${f.css} translateZ(${SIZE / 2}px)`, backfaceVisibility: 'hidden' }}
            >
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] font-bold uppercase text-slate-700">
                {f.label}
              </span>
              {CELLS.flatMap((y) =>
                CELLS.map((x) => {
                  const dir = cellDirection(f.id, x, y)
                  const middle = x === 0 && y === 0
                  return (
                    <button
                      key={`${x}${y}`}
                      type="button"
                      tabIndex={middle ? 0 : -1}
                      title={`Ver de: ${directionName(dir).toLowerCase()}`}
                      aria-label={`Ver de: ${directionName(dir).toLowerCase()}`}
                      onClick={() => go(dir)}
                      className="hover:bg-[var(--color-accent)]/35"
                    />
                  )
                }),
              )}
            </div>
          ))}
        </div>
      </div>
      <p className="pointer-events-none whitespace-nowrap rounded-full bg-white/90 px-2 text-center text-[11px] leading-4 text-[var(--color-text-muted)]">
        <b className="text-[var(--color-text)]">{mode === '3d' ? '3D' : mode === 'planta' ? 'Planta' : 'Corte'}</b>
      </p>
      <p
        ref={(el) => {
          link.name = el
        }}
        className="pointer-events-none mt-0.5 rounded bg-white/90 px-1 text-center text-[10px] leading-3 text-[var(--color-text-muted)]"
      />
    </div>
  )
}
