import { useEditorStore } from '@/store/editorStore'
import { getElementWorldElevation } from '@/utils/levels'
import type { ElementRecord } from '@/types'

export function useElementBaseY(element: ElementRecord): number {
  const levels = useEditorStore((s) => s.levels)
  return getElementWorldElevation(levels, element.placement)
}
