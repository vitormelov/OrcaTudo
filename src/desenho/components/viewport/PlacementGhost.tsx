import { useLayoutEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { useEditorStore } from '@/store/editorStore'
import { registry } from '@/engine/registry'
import { typedPoint, dimKind, useDimInput } from '@/modules/dimInput'
import type { ElementRecord } from '@/types'

const noop = () => {}
const noRaycast = () => null

/**
 * The element the active tool would create, drawn translucent under the cursor, so you see
 * where (and how big) it lands before clicking. Never takes the pointer.
 */
export function PlacementGhost() {
  const toolId = useEditorStore((s) => s.activeToolId)
  const mouse = useEditorStore((s) => s.snapCursor)
  const draft = useEditorStore((s) => s.draftVertices)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  // the model matters for some previews (a vaga stops against others, a portão finds its tapume)
  const elements = useEditorStore((s) => s.elements)
  const dimTexts = useDimInput((s) => s.texts)
  const group = useRef<THREE.Group>(null)

  const kind = dimKind(toolId, draft.length)
  const from = kind === 'rect' ? draft[0] : draft[draft.length - 1]
  const at = (kind && from ? typedPoint(kind, from, mouse, dimTexts) : null) ?? mouse

  const element = useMemo<ElementRecord | null>(() => {
    const tool = registry.getTool(toolId)
    if (!tool?.preview || !at) return null
    const proto = tool.preview(at, draft)
    if (!proto) return null
    return {
      ...proto,
      id: '__preview__',
      name: proto.name || 'Prévia',
      placement: { levelId: proto.placement?.levelId || activeLevelId || '', offset: proto.placement?.offset ?? 0 },
      meta: { createdAt: 0, updatedAt: 0 },
    } as ElementRecord
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toolId, at?.[0], at?.[1], draft, activeLevelId, elements])

  // Nothing inside the preview may catch clicks or hovers meant for the drawing.
  useLayoutEffect(() => {
    group.current?.traverse((o) => {
      ;(o as THREE.Mesh).raycast = noRaycast
    })
  })

  if (!element) return null
  const Render = registry.get(element.type)?.Render
  if (!Render) return null
  return (
    <group ref={group}>
      <Render element={element} selected={false} ghost onSelect={noop} />
    </group>
  )
}
