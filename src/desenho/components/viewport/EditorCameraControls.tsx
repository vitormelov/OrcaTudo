import { useEffect, useLayoutEffect, useRef } from 'react'
import { useThree, useFrame } from '@react-three/fiber'
import { OrbitControls, OrthographicCamera } from '@react-three/drei'
import { useEditorStore } from '@/store/editorStore'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'

/** Below this distance to the orbit point, zooming in walks forward instead (m) */
const NEAR = 3
/** How far one wheel step walks, m */
const STEP = 0.5

/** Right-click rotate · Middle-drag pan · Scroll zoom · Shift+left pan · Left free for tools */
export function EditorCameraControls() {
  const controlsRef = useRef<OrbitControlsImpl>(null)
  const { gl, camera } = useThree()
  const shiftRef = useRef(false)
  const mode = useEditorStore((s) => s.viewMode)
  const sectionDir = useEditorStore((s) => s.sectionDir)
  const plan = mode === 'planta'
  // Planta and corte are orthographic and never tilt.
  const flat = mode !== '3d'

  // Each orthographic camera gives back the one it replaced, which between two flat views
  // (planta → corte, corte A → B) is one already gone. In 3D it is always this one.
  const set = useThree((s) => s.set)
  const size = useThree((s) => s.size)
  const perspective = useRef(camera as THREE.PerspectiveCamera).current
  useLayoutEffect(() => {
    if (mode !== '3d') return
    perspective.aspect = size.width / size.height
    perspective.updateProjectionMatrix()
    set({ camera: perspective as never })
  }, [mode, perspective, set, size.width, size.height])

  useEffect(() => {
    const el = gl.domElement
    const onContextMenu = (e: Event) => e.preventDefault()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        shiftRef.current = true
        const c = controlsRef.current
        if (c) {
          c.mouseButtons.LEFT = THREE.MOUSE.PAN
        }
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        shiftRef.current = false
        const c = controlsRef.current
        if (c) {
          c.mouseButtons.LEFT = -1 as THREE.MOUSE
        }
      }
    }

    // Close to the orbit point the usual zoom (a fraction of the distance) crawls and then
    // stops. There, each wheel step moves camera and orbit point together a fixed amount
    // towards the cursor, so you can keep going in and look at objects up close.
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const onWheel = (e: WheelEvent) => {
      const c = controlsRef.current
      if (!c || e.deltaY >= 0 || useEditorStore.getState().viewMode !== '3d') return
      const cam = c.object as THREE.PerspectiveCamera
      if (!cam.isPerspectiveCamera) return
      const dist = cam.position.distanceTo(c.target)
      if (dist > NEAR) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const rect = el.getBoundingClientRect()
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, cam)
      const notches = Math.min(3, Math.max(1, Math.abs(e.deltaY) / 100))
      const step = raycaster.ray.direction.multiplyScalar(STEP * notches)
      cam.position.add(step)
      c.target.add(step)
      c.update()
    }

    el.parentElement?.addEventListener('wheel', onWheel, { capture: true, passive: false })
    el.addEventListener('contextmenu', onContextMenu)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      el.parentElement?.removeEventListener('wheel', onWheel, { capture: true })
      el.removeEventListener('contextmenu', onContextMenu)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [gl, camera])

  useFrame(() => {
    controlsRef.current?.update()
  })

  return (
    <>
      {/* Planta baixa: orthographic camera looking straight down (no perspective). */}
      {plan && (
        <OrthographicCamera makeDefault position={[0, 200, 0.001]} zoom={40} near={0.1} far={1000} />
      )}
      {mode === 'corte' && (
        <OrthographicCamera
          key={sectionDir}
          makeDefault
          position={sectionDir === 'A' ? [0, 1.5, 200] : [200, 1.5, 0]}
          zoom={40}
          near={0.1}
          far={1000}
        />
      )}
      <OrbitControls
        // A new camera needs new controls.
        key={mode === 'corte' ? `corte-${sectionDir}` : mode}
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.1}
        zoomToCursor
        rotateSpeed={0.55}
        zoomSpeed={0.9}
        panSpeed={flat ? 1 : 0.8}
        screenSpacePanning
        // In planta the view never tilts: right and middle buttons pan, wheel zooms.
        enableRotate={!flat}
        mouseButtons={{
          LEFT: -1 as THREE.MOUSE,
          MIDDLE: THREE.MOUSE.PAN,
          RIGHT: flat ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
        }}
        minPolarAngle={0}
        maxPolarAngle={mode === 'corte' ? Math.PI / 2 : Math.PI / 2.05}
        minDistance={NEAR * 0.6}
        maxDistance={150}
        minZoom={3}
        maxZoom={800}
        target={[0, 0.5, 0]}
      />
    </>
  )
}
