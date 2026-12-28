import { create } from 'zustand'
import { rememberAll } from '@/modules/sticky'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, events as createPointerEvents, useFrame, useThree, type RootState, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { EXISTING_COLOR, fullyExisting } from '@/engine/existing'
import { registry } from '@/engine/registry'
import { snapToScene, snapWorldToGrid } from '@/engine/snap'
import { useEditorStore } from '@/store/editorStore'
import { sceneSnapCandidates, underlaySnapper } from '@/modules/snapCandidates'
import { axisReference, lockToAxis, useAxisLock } from '@/modules/axisLock'
import { planVisibility, viewRangeOf, visibilityNow } from '@/modules/viewRange'
import { outsideSectionBox, SectionBox } from '@/components/viewport/SectionBox'
import { CameraDistanceTracker } from '@/components/viewport/DotGrid'
import { EditorCameraControls } from '@/components/viewport/EditorCameraControls'
import { CameraRig } from '@/components/viewport/CameraRig'
import { DraftPreview } from '@/components/viewport/DraftPreview'
import { SnapTracker } from '@/components/viewport/SnapTracker'
import { LevelPlanes } from '@/components/viewport/LevelPlanes'
import { ViewBar } from '@/components/viewport/ViewBar'
import { UnderlayLayer } from '@/components/viewport/UnderlayLayer'
import { CalibrateDialog } from '@/components/layout/CalibrateDialog'
import { grabUnderlay, underlayAt, useUnderlayTool } from '@/modules/underlay/tools'
import { screenProjector } from '@/components/viewport/screen'
import { justDragged, markDragEnd } from '@/modules/shared'
import { trackDrag } from '@/modules/drag'
import { barButton, barButtonOn, useDismiss } from '@/components/ui/Flyout'
import { anchorOf, applyMove, isMovable, planMove, translateProps } from '@/modules/structure/connections'
import { cancelCopy, canGrabUnderlay, confirmCopyPick, copySet, getClipboard, movedPreview, useCopyTool } from '@/modules/copy'
import { hoverAt, setAlignView, useAlignStore, type Edge } from '@/modules/align'
import { Html, Line } from '@react-three/drei'
import { FOOTING_PRESETS } from '@/modules/structure/footing'
import type { ToolPointerEvent } from '@/engine/types'
import { formatLength, formatNumber } from '@/utils/format'
import type { ElementRecord, Underlay, Vec2, Vec3 } from '@/types'
import { PlacementGhost } from '@/components/viewport/PlacementGhost'
import { SectionLevels } from '@/components/viewport/SectionLevels'
import { ToolWheel } from './ToolWheel'
import { ViewCube, ViewCubeSync } from '@/components/viewport/ViewCube'

/** Tools whose clicks use the snapped cursor on the active level plane */
const DRAW_TOOLS = new Set([
  'floor.draw',
  'wall.draw',
  'room.draw',
  'measure',
  'footing.place',
  'pile.place',
  'column.place',
  'beam.draw',
  'slab.draw',
  'site.rect',
  'site.draw',
  'copy.place',
  'copy',
  'move',
  'underlay.calibrate',
  'underlay.move',
])
/** Drawing tools: the listed ones plus any tool that creates an element (canteiro, escavação…). */
function isDrawTool(id: string) {
  return DRAW_TOOLS.has(id) || !!registry.getTool(id)?.elementType
}
/** Tools that act on the clicked element */
const ELEMENT_TOOLS = new Set(['ceiling.create', 'door.place', 'window.place', 'delete', 'edit', 'align'])

/** Ignore the duplicate event R3F can fire right after a handled click. */
let lastDispatchAt = 0
function claimDispatch(): boolean {
  const now = performance.now()
  if (now - lastDispatchAt < 50) return false
  lastDispatchAt = now
  return true
}

const clickRaycaster = new THREE.Raycaster()
const clickNdc = new THREE.Vector2()
const clickPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const clickHit = new THREE.Vector3()

/**
 * Snap computed from the click itself (ray → active level plane → vertex/grid), the same
 * rule the cursor preview uses, so it never depends on the preview having caught up.
 */
function snapFromClick(three: RootState, nativeEvent: MouseEvent): Vec2 | null {
  const store = useEditorStore.getState()
  const rect = three.gl.domElement.getBoundingClientRect()
  clickNdc.set(
    ((nativeEvent.clientX - rect.left) / rect.width) * 2 - 1,
    -((nativeEvent.clientY - rect.top) / rect.height) * 2 + 1,
  )
  clickRaycaster.setFromCamera(clickNdc, three.camera)
  const level = store.levels.find((l) => l.id === store.activeLevelId) ?? store.levels[0]
  clickPlane.constant = -(level?.elevation ?? 0)
  if (!clickRaycaster.ray.intersectPlane(clickPlane, clickHit)) return null
  const project = screenProjector(three.camera, rect)
  const raw = snapToScene(
    [clickHit.x, clickHit.y, clickHit.z],
    store.cameraDistance,
    sceneSnapCandidates(store),
    {
      cursor: [nativeEvent.clientX - rect.left, nativeEvent.clientY - rect.top],
      project,
    },
    underlaySnapper(store),
  )
  const snap = lockToAxis(raw, axisReference(), level?.elevation ?? 0, project)
  store.setSnapCursor(snap.point, snap.kind)
  return snap.point
}

function runTool(point: Vec3, nativeEvent: MouseEvent, three: RootState, elementId?: string) {
  const store = useEditorStore.getState()
  const tool = registry.getTool(store.activeToolId)
  if (!tool?.onPointerDown) return
  const snapped: Vec2 =
    snapFromClick(three, nativeEvent) ?? snapWorldToGrid(point, store.cameraDistance)
  const event: ToolPointerEvent = {
    point,
    snapped,
    button: 0,
    shiftKey: nativeEvent.shiftKey,
    elementId,
    nativeEvent: nativeEvent as PointerEvent,
  }
  tool.onPointerDown(event, {
    toolId: store.activeToolId,
    draftVertices: store.draftVertices,
    measurePoints: store.measurePoints,
  })
}

function elementIdOf(object: THREE.Object3D | null): string | undefined {
  for (let o = object; o; o = o.parent) {
    const id = o.userData?.elementId as string | undefined
    if (id) return id
  }
  return undefined
}

/** Same rule the renderer uses: other packages and higher levels are context only. */
function isEditable(el: ElementRecord, store: ReturnType<typeof useEditorStore.getState>): boolean {
  const activeY =
    (store.levels.find((l) => l.id === store.activeLevelId) ?? store.levels[0])?.elevation ?? 0
  const elementY = store.levels.find((l) => l.id === el.placement.levelId)?.elevation ?? 0
  if (elementY > activeY + 1e-3) return false
  // In plan, what the view range shows light is only a reference.
  if (visibilityNow(el) !== 'normal') return false
  const pkg = registry.get(el.type)?.package
  return store.activePackage === 'orcamento' || store.activePackage === 'completo' || pkg === store.activePackage
}

/** True if the click ray also hits an editable element farther than the ground plane. */
function hasEditableHitBeyond(e: ThreeEvent<MouseEvent>): boolean {
  const store = useEditorStore.getState()
  return e.intersections.some((hit) => {
    if (hit.object === e.eventObject) return false
    const id = elementIdOf(hit.object)
    const el = id ? store.elements.find((x) => x.id === id) : undefined
    return el ? isEditable(el, store) : false
  })
}

/**
 * First editable element under the cursor (ghosts are see-through). A column wins over a
 * beam or slab touching it at the same spot (in plan the beam covers the column top).
 */
function pickElement(e: ThreeEvent<PointerEvent | MouseEvent>, store: ReturnType<typeof useEditorStore.getState>) {
  let first: { id: string; distance: number } | undefined
  for (const hit of e.intersections) {
    const hid = elementIdOf(hit.object)
    const el = hid ? store.elements.find((x) => x.id === hid) : undefined
    if (!el || !isEditable(el, store)) continue
    if (!first) first = { id: el.id, distance: hit.distance }
    if (el.type === 'column' && hit.distance - first.distance < 0.6) return el.id
    if (hit.distance - first.distance >= 0.6) break
  }
  return first?.id
}
/** Set when a press lands on an element (then dragging moves it instead of box-selecting). */
let pressedElement = false
/** A wall/beam end grip is being dragged (the selection window must not start). */
let gripDragging = false

/**
 * Seleção por janela (like Revit): press on empty space and drag. Left→right (solid frame)
 * takes what is entirely inside; right→left (dashed) also what the frame touches.
 * Ctrl adds to the current selection. Only the active level's editable elements count.
 */
function MarqueeSelect() {
  const getThree = useThree((s) => s.get)

  useEffect(() => {
    const canvas = getThree().gl.domElement
    const onDown = (down: PointerEvent) => {
      pressedElement = false
      const store = useEditorStore.getState()
      if (store.activeToolId !== 'select' || down.button !== 0 || down.shiftKey) return
      // A selected base that is not locked moves with the drag, instead of opening the window.
      const base = down.ctrlKey || down.metaKey ? null : draggableUnderlay(getThree(), down)
      if (base) return startUnderlayDrag(base, down, getThree())
      const rect = canvas.getBoundingClientRect()
      let active = false
      const onMove = (ev: PointerEvent) => {
        if (!active) {
          if (pressedElement || gripDragging) return stop()
          if (Math.hypot(ev.clientX - down.clientX, ev.clientY - down.clientY) < 6) return
          active = true
        }
        useMarquee.getState().set({
          x0: down.clientX - rect.left,
          y0: down.clientY - rect.top,
          x1: ev.clientX - rect.left,
          y1: ev.clientY - rect.top,
        })
      }
      const onEnd = (cancelled: boolean, ev?: PointerEvent) => {
        useMarquee.getState().set(null)
        if (!active || cancelled || !ev) return
        markDragEnd()
        const box = {
          x0: Math.min(down.clientX, ev.clientX) - rect.left,
          x1: Math.max(down.clientX, ev.clientX) - rect.left,
          y0: Math.min(down.clientY, ev.clientY) - rect.top,
          y1: Math.max(down.clientY, ev.clientY) - rect.top,
        }
        const crossing = ev.clientX < down.clientX
        const ids = elementsInBox(getThree(), rect, box, crossing)
        const s = useEditorStore.getState()
        const next = ev.ctrlKey || ev.metaKey ? [...new Set([...s.selectedIds, ...ids])] : ids
        s.setSelectedIds(next)
        if (ids.length) s.notify(`${next.length} elemento(s) selecionado(s) · Delete apaga`)
      }
      const stop = trackDrag(onMove, onEnd)
    }
    // Capture: runs before R3F's handlers, which then flag a press on an element.
    canvas.addEventListener('pointerdown', onDown, true)
    return () => canvas.removeEventListener('pointerdown', onDown, true)
  }, [getThree])

  return null
}

const corner = new THREE.Vector3()
const bounds = new THREE.Box3()

/** Editable elements of the active level whose on-screen extent is in (or touches) the box. */
function elementsInBox(
  three: RootState,
  rect: DOMRect,
  box: { x0: number; x1: number; y0: number; y1: number },
  crossing: boolean,
): string[] {
  const store = useEditorStore.getState()
  const extent = new Map<string, { x0: number; x1: number; y0: number; y1: number }>()
  three.scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return
    const id = elementIdOf(o)
    if (!id) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    bounds.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld)
    const e = extent.get(id) ?? { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z)
      corner.project(three.camera)
      const x = ((corner.x + 1) / 2) * rect.width
      const y = ((1 - corner.y) / 2) * rect.height
      e.x0 = Math.min(e.x0, x)
      e.x1 = Math.max(e.x1, x)
      e.y0 = Math.min(e.y0, y)
      e.y1 = Math.max(e.y1, y)
    }
    extent.set(id, e)
  })
  const ids: string[] = []
  for (const [id, e] of extent) {
    const el = store.elements.find((x) => x.id === id)
    if (!el || el.placement.levelId !== store.activeLevelId || !isEditable(el, store)) continue
    const inside = e.x0 >= box.x0 && e.x1 <= box.x1 && e.y0 >= box.y0 && e.y1 <= box.y1
    const touches = e.x1 >= box.x0 && e.x0 <= box.x1 && e.y1 >= box.y0 && e.y0 <= box.y1
    if (crossing ? touches : inside) ids.push(id)
  }
  return ids
}

/** What the last press picked, so the click that follows selects the same element. */
let preferredPick: { id: string; at: number } | null = null

const dragRaycaster = new THREE.Raycaster()
const dragNdc = new THREE.Vector2()
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

function rayToPlane(three: RootState, ev: { clientX: number; clientY: number }, y: number): Vec2 | null {
  const rect = three.gl.domElement.getBoundingClientRect()
  dragNdc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
  dragRaycaster.setFromCamera(dragNdc, three.camera)
  dragPlane.constant = -y
  const hit = new THREE.Vector3()
  return dragRaycaster.ray.intersectPlane(dragPlane, hit) ? [hit.x, hit.z] : null
}

/**
 * Select tool: press on an element and drag to move it (or the whole selection, if it is
 * part of it). What is connected follows — see planMove. Snaps like drawing does.
 */
function startMoveDrag(id: string, native: PointerEvent, three: RootState) {
  const store = useEditorStore.getState()
  const el = store.elements.find((e) => e.id === id)
  if (!el || !isMovable(el)) return
  const level = store.levels.find((l) => l.id === store.activeLevelId) ?? store.levels[0]
  const y = level?.elevation ?? 0
  const start = rayToPlane(three, native, y)
  const anchor = anchorOf(el)
  if (!start || !anchor) return

  const before = structuredClone(store.elements)
  const ids = store.selectedIds.includes(id)
    ? store.selectedIds.filter((sid) => {
        const e = before.find((x) => x.id === sid)
        return e ? isMovable(e) : false
      })
    : [id]
  const plan = planMove(ids, before)
  // Snap to what stays put (not to the pieces being moved).
  const candidates = sceneSnapCandidates({
    ...store,
    elements: before.filter((x) => !plan.whole.has(x.id) && !plan.points.some((p) => p.id === x.id)),
    draftVertices: [],
  })
  let started = false
  let last: Vec2 = [0, 0]

  const onMove = (ev: PointerEvent) => {
    if (!started) {
      if (Math.hypot(ev.clientX - native.clientX, ev.clientY - native.clientY) < 5) return
      started = true
      if (!useEditorStore.getState().selectedIds.includes(id)) useEditorStore.getState().selectOne(id)
      three.gl.domElement.style.cursor = 'grabbing'
    }
    const hit = rayToPlane(three, ev, y)
    if (!hit) return
    const s = useEditorStore.getState()
    const target: Vec3 = [anchor[0] + hit[0] - start[0], y, anchor[1] + hit[1] - start[1]]
    const rect = three.gl.domElement.getBoundingClientRect()
    const project = screenProjector(three.camera, rect)
    const cursor = project(target) ?? [ev.clientX - rect.left, ev.clientY - rect.top]
    const snap = lockToAxis(
      snapToScene(target, s.cameraDistance, candidates, { cursor, project }, underlaySnapper(s)),
      anchor,
      y,
      project,
    )
    const d: Vec2 = [snap.point[0] - anchor[0], snap.point[1] - anchor[1]]
    if (Math.abs(d[0] - last[0]) < 1e-9 && Math.abs(d[1] - last[1]) < 1e-9) return
    const moved = applyMove(plan, before, d[0], d[1])
    // Some elements are kept to some places (a vaga stays on its estacionamento, off other vagas).
    let refused = false
    const next = moved.map((e) => {
      const fit = plan.whole.has(e.id) ? registry.get(e.type)?.fitPlacement : undefined
      if (!fit) return e
      const f = fit(e, moved)
      if (!f) refused = true
      return f ?? e
    })
    if (refused) return
    last = d
    s.setSnapCursor(snap.point, snap.kind)
    s.setElements(next, false)
  }
  const onEnd = (cancelled: boolean) => {
    three.gl.domElement.style.cursor = ''
    useAxisLock.getState().set(null)
    if (!started) return
    if (cancelled) {
      const s = useEditorStore.getState()
      s.setSnapCursor(null)
      s.setElements(before, false)
      return
    }
    markDragEnd()
    if (last[0] !== 0 || last[1] !== 0) {
      const s = useEditorStore.getState()
      s.commitPreview(before)
      const n = plan.whole.size + new Set(plan.points.map((p) => p.id)).size
      if (n > ids.length) s.notify(`Movido junto com ${n - ids.length} elemento(s) conectado(s)`)
    }
  }
  trackDrag(onMove, onEnd)
}

function activeLevelY(): number {
  const s = useEditorStore.getState()
  return (s.levels.find((l) => l.id === s.activeLevelId) ?? s.levels[0])?.elevation ?? 0
}

function draggableUnderlay(three: RootState, ev: PointerEvent): Underlay | null {
  const id = useEditorStore.getState().selectedUnderlayId
  const p = id ? rayToPlane(three, ev, activeLevelY()) : null
  const u = p && underlayAt(p)
  return u && u.id === id && !u.locked ? u : null
}

/**
 * Drags a base. Taken by one of its lines or corners, that exact point is what snaps to the
 * model (and to the other bases), so it lands right on a corner.
 */
function startUnderlayDrag(u: Underlay, down: PointerEvent, three: RootState) {
  const y = activeLevelY()
  const start = rayToPlane(three, down, y)
  if (!start) return
  const snapAt = (p: Vec2, only: 'self' | 'others') => {
    const s = useEditorStore.getState()
    const rect = three.gl.domElement.getBoundingClientRect()
    const project = screenProjector(three.camera, rect)
    const target: Vec3 = [p[0], y, p[1]]
    const underlays = s.underlays.filter((x) => (x.id === u.id) === (only === 'self'))
    const cursor = project(target) ?? [down.clientX - rect.left, down.clientY - rect.top]
    const candidates = only === 'self' ? [] : sceneSnapCandidates(s)
    return { snap: snapToScene(target, s.cameraDistance, candidates, { cursor, project }, underlaySnapper({ ...s, underlays })), project }
  }
  const own = snapAt(start, 'self').snap
  const grab: Vec2 = own.kind === 'grid' ? start : own.point
  let started = false

  const onMove = (ev: PointerEvent) => {
    if (!started) {
      // The press was on an element or a grip lying over the base: that is what moves.
      if (pressedElement || gripDragging) return stop()
      if (Math.hypot(ev.clientX - down.clientX, ev.clientY - down.clientY) < 5) return
      started = true
      three.gl.domElement.style.cursor = 'grabbing'
    }
    const hit = rayToPlane(three, ev, y)
    if (!hit) return
    const { snap: raw, project } = snapAt([grab[0] + hit[0] - start[0], grab[1] + hit[1] - start[1]], 'others')
    const snap = lockToAxis(raw, grab, y, project)
    const s = useEditorStore.getState()
    s.setSnapCursor(snap.point, snap.kind)
    // Only a ghost goes along; the base itself changes place when the button is let go.
    useUnderlayTool.getState().setDragged([u.position[0] + snap.point[0] - grab[0], u.position[1] + snap.point[1] - grab[1]])
  }
  const onEnd = (cancelled: boolean) => {
    three.gl.domElement.style.cursor = ''
    useAxisLock.getState().set(null)
    if (!started) return
    const s = useEditorStore.getState()
    s.setSnapCursor(null)
    const to = useUnderlayTool.getState().dragged
    useUnderlayTool.getState().setDragged(null)
    if (cancelled) return
    markDragEnd()
    if (!to) return
    s.updateUnderlay(u.id, { position: to })
    s.commitUnderlayMove(u.id, u.position)
    s.notify('PDF movido · use Travar para ele não sair do lugar')
  }
  const stop = trackDrag(onMove, onEnd)
}

function SceneContent() {
  const elements = useEditorStore((s) => s.elements)
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const levels = useEditorStore((s) => s.levels)
  const hiddenTypes = useEditorStore((s) => s.hiddenTypes)
  const hiddenPackages = useEditorStore((s) => s.hiddenPackages)
  const activePackage = useEditorStore((s) => s.activePackage)
  const activeLevel = levels.find((l) => l.id === activeLevelId) ?? levels[0]
  const activeY = activeLevel?.elevation ?? 0
  const plan = useEditorStore((s) => s.viewMode === 'planta')
  const viewRanges = useEditorStore((s) => s.viewRanges)
  const getThree = useThree((s) => s.get)

  const onGroundClick = useCallback((e: ThreeEvent<MouseEvent>) => {
    const store = useEditorStore.getState()
    // Elements below the drawing plane (sapatas, enterradas) would never get the click:
    // when selecting or deleting, let it pass through to them.
    if (
      (store.activeToolId === 'select' || store.activeToolId === 'delete' || store.activeToolId === 'edit') &&
      e.nativeEvent.button === 0 &&
      hasEditableHitBeyond(e)
    ) {
      return
    }
    e.stopPropagation()
    if (e.nativeEvent.button !== 0 || e.nativeEvent.shiftKey) return
    if (justDragged()) return
    if (!claimDispatch()) return
    if (store.activeToolId === 'select') {
      if (e.nativeEvent.ctrlKey || e.nativeEvent.metaKey) return
      // With something selected, the first click on empty space only lets go of it.
      const base = store.selectedIds.length ? null : underlayAt([e.point.x, e.point.z])
      if (base && !base.locked && canGrabUnderlay()) {
        const at = snapFromClick(getThree(), e.nativeEvent)
        if (at) grabUnderlay(base.id, at)
        return
      }
      if (base && !base.locked) store.selectUnderlay(base.id)
      else store.selectOne(null)
      return
    }
    runTool([e.point.x, e.point.y, e.point.z], e.nativeEvent, getThree())
  }, [getThree])

  const onElementSelect = useCallback((id: string, worldPoint?: Vec3, nativeEvent?: Event) => {
    const store = useEditorStore.getState()
    const toolId = store.activeToolId
    const mouse = nativeEvent as MouseEvent | undefined
    if (mouse?.shiftKey) return
    if (justDragged()) return
    if (preferredPick && performance.now() - preferredPick.at < 1500) id = preferredPick.id
    if (!claimDispatch()) return

    if ((isDrawTool(toolId) || ELEMENT_TOOLS.has(toolId)) && worldPoint) {
      runTool(worldPoint, mouse ?? new MouseEvent('click'), getThree(), id)
      return
    }
    if (mouse?.ctrlKey || mouse?.metaKey) store.toggleSelected(id)
    else store.selectOne(id)
  }, [getThree])

  const onElementPointerDown = useCallback((e: ThreeEvent<PointerEvent>) => {
    const store = useEditorStore.getState()
    preferredPick = null
    if (store.activeToolId !== 'select' || e.nativeEvent.button !== 0 || e.nativeEvent.shiftKey) return
    const id = pickElement(e, store)
    if (id) pressedElement = true
    if (e.nativeEvent.ctrlKey || e.nativeEvent.metaKey) {
      preferredPick = id ? { id, at: performance.now() } : null
      return
    }
    preferredPick = id ? { id, at: performance.now() } : null
    e.stopPropagation()
    if (id) startMoveDrag(id, e.nativeEvent, getThree())
  }, [getThree])

  const levelElevation = useMemo(
    () => new Map(levels.map((l) => [l.id, l.elevation])),
    [levels],
  )

  const renderables = useMemo(() => {
    const range = viewRangeOf(activeLevelId, levels, viewRanges)
    return elements.map((el) => {
      if (hiddenTypes.includes(el.type)) return null
      // Completo: a package switched off is not drawn at all.
      if (activePackage === 'completo' && hiddenPackages.includes(registry.get(el.type)?.package ?? 'terreno')) return null
      const mod = registry.get(el.type)
      if (!mod) return null
      const Render = mod.Render
      let underlay = false
      if (plan) {
        // Planta baixa of the active level, cut by its faixa da vista (view range).
        const v = planVisibility(el, levels, activeLevelId, range)
        if (v === 'hidden') return null
        if (v === 'ghost') underlay = true
      }
      // Context, not editable: levels above the active one and the other package's elements.
      const ghost =
        underlay ||
        (levelElevation.get(el.placement.levelId) ?? 0) > activeY + 1e-3 ||
        (activePackage !== 'orcamento' && activePackage !== 'completo' && mod.package !== activePackage)
      return (
        <Render
          key={el.id}
          element={shownAs(el)}
          selected={selectedIds.includes(el.id)}
          ghost={ghost}
          onSelect={onElementSelect}
        />
      )
    })
  }, [elements, selectedIds, onElementSelect, hiddenTypes, hiddenPackages, levelElevation, activeY, activePackage, plan, levels, activeLevelId, viewRanges])

  return (
    <>
      <color attach="background" args={['#ffffff']} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[8, 16, 6]} intensity={1.0} />
      <directionalLight position={[-10, 8, -6]} intensity={0.25} />
      <hemisphereLight args={['#ffffff', '#e5e7eb', 0.4]} />

      <LevelPlanes />
      <CameraDistanceTracker />
      <SnapTracker />
      <EditorCameraControls />
      <CameraRig />
      <ViewCubeSync />
      <DraftPreview />
      <PlacementGhost />
      <SectionLevels />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, activeY, 0]} onClick={onGroundClick}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial visible={false} />
      </mesh>

      <group onPointerDown={onElementPointerDown}>{renderables}</group>
      <CopyPreview />
      <AlignOverlay />
      <MarqueeSelect />
      <AxisGuide />
      <UnderlayLayer />
      <SectionBox />
      <EndpointGrips />
    </>
  )
}

/** Align tool: highlights the face under the cursor and the chosen reference. */
function AlignOverlay() {
  const activeToolId = useEditorStore((s) => s.activeToolId)
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const reference = useAlignStore((s) => s.reference)
  const hover = useAlignStore((s) => s.hover)
  const three = useThree()
  const active = activeToolId === 'align'
  const level = levels.find((l) => l.id === activeLevelId) ?? levels[0]
  const y = (level?.elevation ?? 0) + (level?.height ?? 3) + 0.02

  useEffect(() => {
    if (!active) return
    const el = three.gl.domElement
    const onMove = (ev: PointerEvent) => {
      const st = three.get()
      const rect = st.gl.domElement.getBoundingClientRect()
      setAlignView({ project: screenProjector(st.camera, rect), rect })
      hoverAt([ev.clientX - rect.left, ev.clientY - rect.top])
    }
    el.addEventListener('pointermove', onMove)
    return () => el.removeEventListener('pointermove', onMove)
  }, [active, three, level])

  if (!active) return null
  // Drawn at the base and at the top of the story so it reads in plan and in 3D.
  const line = (e: Edge, color: string, width: number) =>
    [level?.elevation ?? 0, y].map((h) => (
      <Line
        key={`${color}${h}`}
        points={[[e.a[0], h + 0.01, e.a[1]], [e.b[0], h + 0.01, e.b[1]]]}
        color={color}
        lineWidth={width}
        depthTest={false}
        renderOrder={5}
        dashed={color !== '#2563eb'}
        dashSize={0.1}
        gapSize={0.06}
      />
    ))
  return (
    <group raycast={() => null}>
      {reference && line(reference, '#2563eb', 4)}
      {hover && line(hover, '#f97316', 3)}
    </group>
  )
}

const useMarquee = create<{
  box: { x0: number; y0: number; x1: number; y1: number } | null
  set: (box: { x0: number; y0: number; x1: number; y1: number } | null) => void
}>((set) => ({ box: null, set: (box) => set({ box }) }))

/** The selection frame: solid when dragging to the right (window), dashed to the left (crossing). */
function MarqueeRect() {
  const box = useMarquee((s) => s.box)
  if (!box) return null
  const crossing = box.x1 < box.x0
  return (
    <div
      className="pointer-events-none absolute z-30"
      style={{
        left: Math.min(box.x0, box.x1),
        top: Math.min(box.y0, box.y1),
        width: Math.abs(box.x1 - box.x0),
        height: Math.abs(box.y1 - box.y0),
        border: `1.5px ${crossing ? 'dashed' : 'solid'} #2563eb`,
        background: crossing ? 'rgba(34,197,94,0.08)' : 'rgba(37,99,235,0.08)',
      }}
    />
  )
}

const SNAP_LABEL: Record<string, string> = {
  endpoint: 'ponto final (canto)',
  midpoint: 'ponto médio',
  center: 'centro',
  nearest: 'mais próximo (na borda)',
  grid: 'livre (1 cm)',
}

/** Alignment line of the axis lock: through the reference, along the locked direction. */
function AxisGuide() {
  const lock = useAxisLock((s) => s.lock)
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  if (!lock) return null
  const y = (levels.find((l) => l.id === activeLevelId)?.elevation ?? 0) + 0.025
  const L = 200
  const [x, z] = lock.ref
  const pts: [number, number, number][] =
    lock.axis === 'x' ? [[x - L, y, z], [x + L, y, z]] : [[x, y, z - L], [x, y, z + L]]
  return (
    <Line
      points={pts}
      color="#0ea5e9"
      lineWidth={1}
      dashed
      dashSize={0.12}
      gapSize={0.1}
      depthTest={false}
      renderOrder={8}
      raycast={() => null}
    />
  )
}

/** Pointer events that ignore the parts of elements cut away by the caixa de corte. */
const canvasEvents: typeof createPointerEvents = (store) => ({
  ...createPointerEvents(store),
  filter: (items) => items.filter((hit) => !(elementIdOf(hit.object) && outsideSectionBox(hit.point))),
})

/*
 * Alças nas pontas (like Revit's grips): with one wall or beam selected, a blue dot at each
 * end; drag it to stretch or shorten the piece. Snaps like drawing does, locks level/plumb
 * with the other end and shows the new length.
 */
const useGripDrag = create<{ label: { at: Vec3; text: string } | null }>(() => ({ label: null }))

function EndpointGrips() {
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const elements = useEditorStore((s) => s.elements)
  const levels = useEditorStore((s) => s.levels)
  const activeToolId = useEditorStore((s) => s.activeToolId)
  useEditorStore((s) => s.viewMode)
  useEditorStore((s) => s.activePackage)
  const label = useGripDrag((s) => s.label)
  const el = selectedIds.length === 1 ? elements.find((e) => e.id === selectedIds[0]) : undefined
  if (!el || activeToolId !== 'select' || (el.type !== 'wall' && el.type !== 'beam' && el.type !== 'road' && el.type !== 'tapume')) return null
  if (!Array.isArray(el.props.start) || !Array.isArray(el.props.end)) return null
  if (!isEditable(el, useEditorStore.getState())) return null
  const level = levels.find((l) => l.id === el.placement.levelId)
  const base = (level?.elevation ?? 0) + (el.placement.offset ?? 0)
  // On top of the piece, so the grip is what the pointer hits first (in plan and in 3D):
  // beams hang from the top of the story, walls rise from the floor.
  const y =
    el.type === 'beam'
      ? base + (level?.height ?? 3)
      : el.type === 'road'
        ? base + 0.06
        : base + Number(el.props.height ?? 2.8)
  return (
    <>
      <Grip el={el} which="start" y={y} />
      <Grip el={el} which="end" y={y} />
      {(el.type === 'road' || el.type === 'tapume') && <ContinueRoad el={el} which="start" y={y} />}
      {(el.type === 'road' || el.type === 'tapume') && <ContinueRoad el={el} which="end" y={y} />}
      {label && (
        <Html position={label.at} center zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
          <div className="-translate-y-5 whitespace-nowrap rounded-md bg-[var(--color-accent)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white shadow">
            {label.text}
          </div>
        </Html>
      )}
    </>
  )
}

const gripPos = new THREE.Vector3()

function Grip({ el, which, y }: { el: ElementRecord; which: 'start' | 'end'; y: number }) {
  const group = useRef<THREE.Group>(null)
  const [hover, setHover] = useState(false)
  const getThree = useThree((s) => s.get)
  const p = el.props[which] as Vec2

  // Same size on screen at any zoom.
  useFrame(({ camera, size }) => {
    const g = group.current
    if (!g) return
    const ortho = camera as THREE.OrthographicCamera
    let mpp: number
    if (ortho.isOrthographicCamera) mpp = (ortho.top - ortho.bottom) / ortho.zoom / size.height
    else {
      g.getWorldPosition(gripPos)
      const fov = (camera as THREE.PerspectiveCamera).fov
      mpp = (2 * gripPos.distanceTo(camera.position) * Math.tan(THREE.MathUtils.degToRad(fov) / 2)) / size.height
    }
    g.scale.setScalar(mpp)
  })

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.nativeEvent.button !== 0) return
    e.stopPropagation()
    // A press on a grip is not the start of a selection window.
    gripDragging = true
    const three = getThree()
    const store = useEditorStore.getState()
    const before = structuredClone(store.elements)
    const other = el.props[which === 'start' ? 'end' : 'start'] as Vec2
    // Arruamento and tapume work as polylines: the ends of other stretches at this point move along.
    const linked: { id: string; key: 'start' | 'end' }[] =
      el.type === 'road' || el.type === 'tapume'
        ? before.flatMap((x) =>
            x.type !== el.type || x.id === el.id || x.placement.levelId !== el.placement.levelId
              ? []
              : (['start', 'end'] as const)
                  .filter((k) => {
                    const q = x.props[k] as Vec2
                    return Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.02
                  })
                  .map((key) => ({ id: x.id, key })),
          )
        : []
    const skip = new Set([el.id, ...linked.map((l) => l.id)])
    // Snap to everything else (not to the pieces being stretched).
    const candidates = sceneSnapCandidates({ ...store, elements: before.filter((x) => !skip.has(x.id)), draftVertices: [] })
    let moved = false
    three.gl.domElement.style.cursor = 'grabbing'
    const onMove = (ev: PointerEvent) => {
      const hit = rayToPlane(three, ev, y)
      if (!hit) return
      const s = useEditorStore.getState()
      const rect = three.gl.domElement.getBoundingClientRect()
      const project = screenProjector(three.camera, rect)
      const target: Vec3 = [hit[0], y, hit[1]]
      const cursor = project(target) ?? [ev.clientX - rect.left, ev.clientY - rect.top]
      const snap = lockToAxis(
        snapToScene(target, s.cameraDistance, candidates, { cursor, project }, underlaySnapper(s)),
        other,
        y,
        project,
      )
      const len = Math.hypot(snap.point[0] - other[0], snap.point[1] - other[1])
      if (len < 0.05) return
      moved = true
      s.setSnapCursor(snap.point, snap.kind)
      const to: Vec2 = [snap.point[0], snap.point[1]]
      s.setElements(
        before.map((x) => {
          if (x.id === el.id) return { ...x, props: { ...x.props, [which]: to } }
          const keys = linked.filter((l) => l.id === x.id)
          if (!keys.length) return x
          const props = { ...x.props }
          for (const k of keys) props[k.key] = to
          return { ...x, props }
        }),
        false,
      )
      useGripDrag.setState({
        label: { at: [(snap.point[0] + other[0]) / 2, y, (snap.point[1] + other[1]) / 2], text: `${formatNumber(len)} m` },
      })
    }
    const onEnd = (cancelled: boolean) => {
      gripDragging = false
      three.gl.domElement.style.cursor = ''
      useAxisLock.getState().set(null)
      useGripDrag.setState({ label: null })
      const s = useEditorStore.getState()
      s.setSnapCursor(null)
      if (cancelled) {
        if (moved) s.setElements(before, false)
        return
      }
      markDragEnd()
      if (!moved) return
      s.commitPreview(before)
      const now = s.elements.find((x) => x.id === el.id)
      if (now) {
        const a = now.props.start as Vec2
        const b = now.props.end as Vec2
        s.notify(`${now.name}: ${formatNumber(Math.hypot(b[0] - a[0], b[1] - a[1]))} m`)
      }
    }
    trackDrag(onMove, onEnd)
  }

  return (
    <group
      ref={group}
      position={[p[0], y + 0.02, p[1]]}
      onPointerDown={onPointerDown}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
        getThree().gl.domElement.style.cursor = 'grab'
      }}
      onPointerOut={() => {
        setHover(false)
        getThree().gl.domElement.style.cursor = ''
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* 1 unit = 1 pixel: blue ring with white center, flat on the floor and facing up */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={30}>
        <circleGeometry args={[hover ? 8 : 6.5, 24]} />
        <meshBasicMaterial color="#2563eb" depthTest={false} transparent />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} renderOrder={31}>
        <circleGeometry args={[hover ? 4.5 : 3.5, 24]} />
        <meshBasicMaterial color="#ffffff" depthTest={false} transparent />
      </mesh>
      {/* invisible, larger grab area (works edge-on in 3D too) */}
      <mesh>
        <sphereGeometry args={[12, 12, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  )
}

/** "+" next to an end of the selected arruamento or tapume: goes on drawing from that point. */
function ContinueRoad({ el, which, y }: { el: ElementRecord; which: 'start' | 'end'; y: number }) {
  const p = el.props[which] as Vec2
  return (
    <Html position={[p[0], y, p[1]]} zIndexRange={[16, 0]} style={{ pointerEvents: 'none' }}>
      <button
        type="button"
        title={`Continuar o ${el.type === 'tapume' ? 'tapume' : 'arruamento'} a partir desta ponta`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          const store = useEditorStore.getState()
          // The new stretch keeps this one's settings (largura, pavimento, altura, material).
          rememberAll(el)
          store.setActiveTool(el.type === 'tapume' ? 'tapume.draw' : 'road.draw')
          store.setDraftVertices([p])
          store.notify('Continue clicando (ou Tab para digitar o comprimento) · Esc termina')
        }}
        style={{ pointerEvents: 'auto', transform: 'translate(10px, -26px)' }}
        className="flex h-5 w-5 items-center justify-center rounded-full border border-[var(--color-accent)] bg-white text-[13px] font-bold leading-none text-[var(--color-accent)] shadow hover:bg-[var(--color-accent)] hover:text-white"
      >
        +
      </button>
    </Html>
  )
}

const noop = () => {}

/** Copy tool: translucent copies following the cursor. */
function CopyPreview() {
  const activeToolId = useEditorStore((s) => s.activeToolId)
  const snapCursor = useEditorStore((s) => s.snapCursor)
  const elements = useEditorStore((s) => s.elements)
  const copyPhase = useCopyTool((s) => s.phase)
  const copyBase = useCopyTool((s) => s.base)
  const copyIds = useCopyTool((s) => s.ids)
  const preview = useMemo(() => {
    if (!snapCursor) return []
    if (activeToolId === 'move') {
      if (copyPhase !== 'place' || !copyBase) return []
      const moved = movedPreview(copyIds, elements, snapCursor[0] - copyBase[0], snapCursor[1] - copyBase[1])
      const ids = new Set(moved.map((e) => e.id))
      return moved.map((el) => ({
        ...el,
        id: `${el.id}__copy`,
        relations: el.relations.hostId && ids.has(el.relations.hostId) ? { ...el.relations, hostId: `${el.relations.hostId}__copy` } : el.relations,
      }))
    }
    let clip: { ids: string[]; anchor: Vec2 } | null = null
    if (activeToolId === 'copy.place') clip = getClipboard()
    else if (activeToolId === 'copy' && copyPhase === 'place' && copyBase) clip = { ids: copyIds, anchor: copyBase }
    if (!clip) return []
    const dx = snapCursor[0] - clip.anchor[0]
    const dz = snapCursor[1] - clip.anchor[1]
    const set = copySet(clip.ids, elements)
    const copied = new Set(set.map((e) => e.id))
    return set.map((el) => ({
      ...el,
      id: `${el.id}__copy`,
      props: el.relations.hostId && el.type !== 'pile' ? el.props : { ...el.props, ...translateProps(el, dx, dz) },
      // Openings point at the previewed wall; piles keep their block if it isn't copied.
      relations:
        el.relations.hostId && (el.type !== 'pile' || clip.ids.length === 0 || copied.has(el.relations.hostId))
          ? { ...el.relations, hostId: `${el.relations.hostId}__copy` }
          : el.relations,
    }))
  }, [activeToolId, snapCursor, elements, copyPhase, copyBase, copyIds])
  if (!preview.length) return null
  // Previews are looked up by id (hosted openings find their previewed wall).
  return (
    <>
      <PreviewElements list={preview} />
      {(activeToolId === 'copy' || activeToolId === 'move') && copyBase && snapCursor && <CopyDimension from={copyBase} to={snapCursor} />}
    </>
  )
}

/** Temporary dimension of Copiar: base point → cursor, with the distance (and its X/Y parts). */
function CopyDimension({ from, to }: { from: Vec2; to: Vec2 }) {
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const y = (levels.find((l) => l.id === activeLevelId)?.elevation ?? 0) + 0.03
  const d = Math.hypot(to[0] - from[0], to[1] - from[1])
  if (d < 1e-3) return null
  const dx = Math.abs(to[0] - from[0])
  const dz = Math.abs(to[1] - from[1])
  const parts = dx > 1e-3 && dz > 1e-3 ? ` (${formatNumber(dx)} × ${formatNumber(dz)})` : ''
  return (
    <group raycast={() => null}>
      <Line
        points={[[from[0], y, from[1]], [to[0], y, to[1]]]}
        color="#2563eb"
        lineWidth={1.5}
        dashed
        dashSize={0.15}
        gapSize={0.08}
        depthTest={false}
        renderOrder={9}
      />
      <Html position={[(from[0] + to[0]) / 2, y, (from[1] + to[1]) / 2]} center zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
        <div className="whitespace-nowrap rounded-md bg-[var(--color-accent)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white shadow">
          {formatNumber(d)} m{parts}
        </div>
      </Html>
    </group>
  )
}

const grayed = new WeakMap<ElementRecord, ElementRecord>()
/** What is all there already shows in gray (walls, columns… paint each part themselves). */
function shownAs(el: ElementRecord): ElementRecord {
  if (!fullyExisting(el) || !('color' in el.props)) return el
  let g = grayed.get(el)
  if (!g) grayed.set(el, (g = { ...el, props: { ...el.props, color: EXISTING_COLOR } }))
  return g
}

function PreviewElements({ list }: { list: ElementRecord[] }) {
  return (
    <group raycast={() => null}>
      {list.map((el) => {
        const Render = registry.get(el.type)?.Render
        return Render ? <Render key={el.id} element={el} selected={false} ghost onSelect={noop} /> : null
      })}
    </group>
  )
}

export function Viewport() {
  const activeToolId = useEditorStore((s) => s.activeToolId)
  const crosshair = isDrawTool(activeToolId) || ELEMENT_TOOLS.has(activeToolId)

  // Bar, drawing and status line one under the other: nothing sits on top of the drawing
  // but the cube and what is momentary.
  return (
    <div className="flex h-full w-full flex-col">
      <ViewBar />
      <div className="relative min-h-0 flex-1 overflow-hidden bg-white" style={{ cursor: crosshair ? 'crosshair' : 'default' }}>
        <CalibrateDialog />
        <MarqueeRect />
        <Canvas
          camera={{ position: [12, 14, 12], fov: 45, near: 0.1, far: 500 }}
          gl={{ antialias: true, alpha: false }}
          dpr={[1, 1.75]}
          events={canvasEvents}
        >
          <SceneContent />
        </Canvas>
        <ViewCube />
        <ToolWheel />
        <Notice />
      </div>
      <StatusBar />
    </div>
  )
}

/** Short message about what just happened. */
function Notice() {
  const notice = useEditorStore((s) => s.notice)
  if (!notice) return null
  return (
    <div className="pointer-events-none absolute inset-x-4 bottom-3 z-20 flex justify-center">
      <div key={notice.id} className="rounded-[var(--radius-md)] bg-[var(--color-text)] px-4 py-2 text-center text-sm text-white shadow-[var(--shadow-md)]">
        {notice.text}
      </div>
    </div>
  )
}

const CONTROLS: [string, string][] = [
  ['Clique', 'seleciona (Ctrl soma)'],
  ['Arrastar no vazio', 'janela de seleção'],
  ['Botão direito', 'gira a vista no 3D, arrasta na planta'],
  ['Botão do meio', 'arrasta a vista'],
  ['Meio parado', 'roda de atalhos'],
  ['Rolagem', 'zoom'],
  ['Espaço', 'gira 90°'],
  ['Tab', 'digita a medida ao desenhar'],
  ['Esc', 'para o que estiver fazendo'],
]

function HelpButton() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="Mouse e teclado" className={`${barButton} ${open ? barButtonOn : ''}`}>
        Controles
      </button>
      {open && (
        <dl className="absolute bottom-full right-0 z-40 mb-2 grid w-80 grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-3 text-xs shadow-[var(--shadow-md)]">
          {CONTROLS.map(([key, what]) => (
            <Fragment key={key}>
              <dt className="font-semibold">{key}</dt>
              <dd className="m-0 text-[var(--color-text-muted)]">{what}</dd>
            </Fragment>
          ))}
        </dl>
      )}
    </div>
  )
}

/** Line under the drawing: what to do now, where the cursor is, whether it is saved. */
function StatusBar() {
  const activeToolId = useEditorStore((s) => s.activeToolId)
  const draftVertices = useEditorStore((s) => s.draftVertices)
  const measureDistance = useEditorStore((s) => s.measureDistance)
  const saveStatus = useEditorStore((s) => s.saveStatus)
  const snapCursor = useEditorStore((s) => s.snapCursor)
  const snapKind = useEditorStore((s) => s.snapKind)
  const footingPreset = useEditorStore((s) => s.footingPreset)
  const alignRef = useAlignStore((s) => s.reference)
  const copyPhaseHint = useCopyTool((s) => s.phase)
  const copyMode = useCopyTool((s) => s.mode)
  const copyHint =
    copyPhaseHint === 'place'
      ? copyMode === 'move'
        ? 'Clique no destino (encaixa nos cantos, meios e centros; trava na horizontal/vertical) · Esc cancela'
        : 'Clique onde fica a cópia (encaixa nos cantos, meios e centros) · cada clique faz mais uma · Esc termina'
      : `${copyMode === 'move' ? 'Mover' : 'Copiar'}: clique no ponto de partida (ex.: um ponto da viga, centro ou canto do pilar) · Esc cancela`
  const underlayFirst = useUnderlayTool((s) => s.first) != null
  const pickCount = useEditorStore((s) => s.selectedIds.length)
  const canMoveBase = useEditorStore((s) => s.underlays.some((u) => u.visible && !u.locked && u.levelId === s.activeLevelId))
  const looseBase = useEditorStore((s) => s.underlays.some((u) => u.id === s.selectedUnderlayId && !u.locked))
  const corte = useEditorStore((s) => s.viewMode === 'corte')
  const completo = useEditorStore((s) => s.activePackage === 'completo')
  const alignHint = alignRef
    ? 'Agora clique na face (paralela) do elemento que deve encostar na referência · Esc cancela'
    : 'Alinhar: clique na face de referência (ex.: borda do pilar) · atalho AA'

  const tip = useMemo(() => {
    switch (activeToolId) {
      case 'room.draw':
        return draftVertices.length === 0
          ? 'Clique no primeiro canto do cômodo'
          : 'Clique no canto oposto — cria piso + 4 paredes · Tab digita largura e profundidade · Esc cancela'
      case 'floor.draw':
        return draftVertices.length === 0
          ? 'Clique nos pontos para desenhar o piso. Feche no primeiro ponto.'
          : `${draftVertices.length} vértices — clique no início para fechar · Tab digita o comprimento · Esc cancela`
      case 'wall.draw':
        return draftVertices.length === 0
          ? 'Clique no ponto inicial da parede'
          : 'Clique para continuar a parede · Tab digita o comprimento · no ponto inicial fecha · Esc termina'
      case 'door.place':
        return 'Clique sobre uma parede para inserir a porta'
      case 'window.place':
        return 'Clique sobre uma parede para inserir a janela'
      case 'ceiling.create':
        return 'Clique sobre um piso para criar o forro'
      case 'footing.place': {
        const label = FOOTING_PRESETS.find((p) => p.type === footingPreset.type)?.label ?? 'Sapata'
        return `Clique para posicionar: ${label} ${footingPreset.shape} (encaixa em pilares) · troque o tipo no botão Sapata`
      }
      case 'pile.place':
        return 'Clique dentro de um bloco para colocar uma estaca (diâmetro e comprimento no painel) · Esc termina'
      case 'column.place':
        return 'Clique para posicionar o pilar (encaixa nos cantos das paredes)'
      case 'beam.draw':
        return draftVertices.length === 0
          ? 'Clique no início da viga'
          : 'Clique para continuar a viga · Tab digita o comprimento · no ponto inicial fecha · Esc termina'
      case 'slab.draw':
        return draftVertices.length === 0
          ? 'Clique nos cantos da laje. Feche no primeiro ponto.'
          : `${draftVertices.length} vértices — clique no início para fechar · Tab digita o comprimento · Esc cancela`
      case 'site.rect':
        return draftVertices.length === 0
          ? 'Clique no primeiro canto do terreno'
          : 'Clique no canto oposto do terreno · Tab digita largura e profundidade · Esc cancela'
      case 'yard.baia':
        return 'Clique onde fica a baia (3 × 3 m) · troque brita / areia fina / média / grossa no painel · Esc termina'
      case 'yard.central_concreto':
      case 'yard.central_forma':
      case 'yard.central_armacao':
        return 'Clique onde fica o centro da central (telheiro com o equipamento) · tamanho e meses de aluguel no painel · Esc termina'
      case 'yard.estacionamento':
        return draftVertices.length === 0
          ? 'Estacionamento: clique no primeiro canto'
          : 'Clique no canto oposto · Tab digita comprimento e largura · piso e cobertura no painel · Esc cancela'
      case 'spot.carro':
      case 'spot.moto':
      case 'spot.bicicleta':
        return 'Clique dentro da área de estacionamento onde fica cada vaga (quantas quiser) · gire 90° no painel ou com a tecla de girar · Esc termina'
      case 'tapume.portao':
        return 'Clique em cima de um tapume onde fica o portão de 4 m · largura e posição no painel · Esc termina'
      case 'tapume.porta':
        return 'Clique em cima de um tapume onde fica a porta de pedestres · Esc termina'
      case 'tapume.draw':
        return draftVertices.length === 0
          ? 'Tapume: clique no início · snap nas quinas do terreno'
          : 'Clique para continuar o tapume · Tab digita o comprimento · altura e material no painel · Esc termina'
      case 'tapume.contorno':
        return 'Clique dentro do terreno: o tapume é criado em todos os lados (depois apague os que não precisam) · Esc termina'
      case 'tree.place':
        return 'Clique onde fica cada árvore · no painel: retirar ou manter, e o porte do tronco · Esc termina'
      case 'facility.refeitorio':
      case 'facility.banheiro':
      case 'facility.escritorio':
      case 'facility.almoxarifado':
      case 'facility.cimento':
      case 'facility.guarita':
        return 'Clique onde fica o centro do barracão (tamanho padrão; ajuste e troque por container no painel) · Esc termina'
      case 'facility.container':
        return "Clique onde fica o centro do container 20' (uso, tamanho e meses de aluguel no painel) · Esc termina"
      case 'road.draw':
        return draftVertices.length === 0
          ? 'Arruamento: clique no início do caminho'
          : 'Clique para continuar o arruamento · Tab digita o comprimento · largura e pavimento no painel · Esc termina'
      case 'locacao.rect':
        return draftVertices.length === 0
          ? 'Locação: clique no primeiro canto do gabarito (em volta da construção)'
          : 'Clique no canto oposto · Tab digita as medidas · Esc cancela'
      case 'paving.rect':
        return draftVertices.length === 0
          ? 'Calçada / área de brita: clique no primeiro canto'
          : 'Clique no canto oposto · Tab digita as medidas · o revestimento (brita, concreto…) fica no painel · Esc cancela'
      case 'paving.draw':
        return draftVertices.length === 0
          ? 'Calçada / área de brita: clique nos cantos. Feche no primeiro ponto.'
          : `${draftVertices.length} vértices — clique no início para fechar · Tab digita o comprimento · Esc cancela`
      case 'excavation.rect':
        return draftVertices.length === 0
          ? 'Escavação: clique no primeiro canto da área a escavar'
          : 'Clique no canto oposto · Tab digita largura e profundidade da área · a profundidade da escavação fica no painel · Esc cancela'
      case 'excavation.draw':
        return draftVertices.length === 0
          ? 'Escavação: clique nos cantos da área a escavar. Feche no primeiro ponto.'
          : `${draftVertices.length} vértices — clique no início para fechar · Tab digita o comprimento · Esc cancela`
      case 'site.draw':
        return draftVertices.length === 0
          ? 'Clique nos cantos do terreno. Feche no primeiro ponto.'
          : `${draftVertices.length} vértices — clique no início para fechar · Tab digita o comprimento · Esc cancela`
      case 'align':
        return alignHint
      case 'underlay.calibrate':
        return underlayFirst
          ? 'Agora clique na outra ponta da medida (encaixa nas linhas do PDF) · Esc cancela'
          : 'Calibrar: clique numa ponta de uma cota do PDF (quanto maior, mais exato)'
      case 'underlay.move':
        return underlayFirst
          ? 'Agora clique onde esse ponto deve ficar (encaixa nos cantos) · Esc cancela'
          : 'Mover PDF: clique num ponto dele (ex.: a quina de um pilar)'
      case 'copy':
      case 'move':
        return copyHint
      case 'copy.place':
        return 'Clique onde quer cada cópia (encaixa na grade e nos cantos) · Esc termina'
      case 'measure':
        return measureDistance != null
          ? `Distância: ${formatLength(measureDistance)} · clique para medir de novo`
          : 'Clique em dois pontos para medir'
      case 'delete':
        return 'Clique em um elemento para apagar'
      case 'edit':
        return 'Clique no objeto que quer editar · Esc cancela'
      default:
        if (activeToolId.startsWith('mep.'))
          return activeToolId.includes('.run.')
            ? draftVertices.length === 0
              ? 'Trecho de instalação: clique no início · os próximos cliques continuam o trecho · Esc termina'
              : 'Clique para continuar · Tab digita o comprimento · altura (e prumada) no painel · Esc termina'
            : 'Clique onde fica o ponto (quantos quiser) · a altura do piso fica no painel · Esc termina'
        return corte
          ? 'Corte: só para conferir. Volte para 3D ou Planta para desenhar.'
          : looseBase
            ? 'Arraste o PDF para mover (encaixa nos elementos) · Travar, no painel, prende no lugar · Esc solta'
          : completo
            ? 'Clique num objeto para selecionar. Para desenhar, abra a aba da disciplina.'
            : 'Clique num objeto para selecionar, ou escolha à esquerda o que desenhar.'
    }
  }, [activeToolId, draftVertices.length, measureDistance, footingPreset, alignHint, corte, completo, underlayFirst, looseBase, copyHint])

  const saveLabel =
    saveStatus === 'saving'
      ? 'Salvando…'
      : saveStatus === 'saved'
        ? 'Salvo'
        : saveStatus === 'error'
          ? 'Erro ao salvar'
          : ''

  // Copiar/Mover, choosing what: the select tool works as usual and Confirmar goes on.
  const picking = copyPhaseHint === 'pick'
  const busy = activeToolId !== 'select' || picking
  // How to leave is the same for every tool: said once, apart from the instruction.
  const text = picking
    ? pickCount
      ? `${copyMode === 'move' ? 'Mover' : 'Copiar'}: ${pickCount} selecionado(s) · Ctrl+clique soma mais`
      : copyMode === 'move'
        ? `Mover: clique no objeto${canMoveBase ? ', ou num canto do PDF para levá-lo' : ''}`
        : 'Copiar: selecione os itens (clique, Ctrl+clique ou janela)'
    : tip.replace(/ · Esc (cancela|termina)$/, '')

  // Fixed height: the drawing must not change size while the text changes.
  return (
    <div className="relative z-30 flex h-10 shrink-0 items-center gap-3 border-t border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text-muted)]">
      <p role="status" title={text} className={`line-clamp-2 min-w-0 flex-1 leading-4 ${busy ? 'font-medium text-[var(--color-text)]' : ''}`}>
        {text}
      </p>
      {picking && pickCount > 0 && (
        <button type="button" onClick={confirmCopyPick} className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-2.5 py-1 text-[11px] font-semibold text-white">
          Confirmar (Enter)
        </button>
      )}
      {picking && (
        <button type="button" onClick={cancelCopy} className="shrink-0 text-[11px] underline">
          Cancelar
        </button>
      )}
      {busy && !picking && <span className="shrink-0 rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[11px]">Esc para</span>}
      {snapCursor && (
        <span className="shrink-0 text-right text-[11px] leading-4 tabular-nums">
          X {formatNumber(snapCursor[0])} · Y {formatNumber(-snapCursor[1] || 0)} m
          {snapKind !== 'grid' && <span className="block text-[10px] leading-3 text-[var(--color-accent)]">{SNAP_LABEL[snapKind]}</span>}
        </span>
      )}
      {saveLabel && <span className={`shrink-0 text-[11px] ${saveStatus === 'error' ? 'font-semibold text-[var(--color-danger)]' : ''}`}>{saveLabel}</span>}
      <HelpButton />
    </div>
  )
}
