import { useMemo } from 'react'
import { Html, Line } from '@react-three/drei'
import { useEditorStore } from '@/store/editorStore'
import { sectionBounds } from '@/components/viewport/CameraRig'
import { formatNumber } from '@/utils/format'

const noRaycast = () => null

/**
 * In a corte: one dashed line per level across the model, with its name and elevation at
 * the end (like the level heads of a Revit section), on the cut plane.
 */
export function SectionLevels() {
  const mode = useEditorStore((s) => s.viewMode)
  const dir = useEditorStore((s) => s.sectionDir)
  const levels = useEditorStore((s) => s.levels)
  const elements = useEditorStore((s) => s.elements)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const box = useMemo(() => (mode === 'corte' ? sectionBounds(elements, levels) : null), [mode, elements, levels])
  if (!box) return null

  const across = dir === 'A'
  const from = across ? box.min.x - 1 : box.max.z + 1
  const to = across ? box.max.x + 1 : box.min.z - 1
  // Just in front of the cut, so the lines are never hidden by the cut faces.
  const depth = across ? (box.min.z + box.max.z) / 2 + 0.05 : (box.min.x + box.max.x) / 2 + 0.05
  const at = (h: number, y: number): [number, number, number] => (across ? [h, y, depth] : [depth, y, h])
  const sorted = [...levels].sort((a, b) => b.elevation - a.elevation)

  return (
    <group>
      {sorted.map((l) => {
        const on = l.id === activeLevelId
        return (
          <group key={l.id}>
            <Line
              points={[at(from, l.elevation), at(to, l.elevation)]}
              color={on ? '#2563eb' : '#64748b'}
              lineWidth={on ? 1.6 : 1}
              dashed
              dashSize={0.4}
              gapSize={0.2}
              raycast={noRaycast}
            />
            <Html position={at(to, l.elevation)} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
              <div
                className={`-translate-y-1/2 translate-x-2 whitespace-nowrap rounded border bg-white/95 px-1.5 py-0.5 text-[11px] shadow-sm ${
                  on ? 'border-[var(--color-accent)] text-[var(--color-accent)]' : 'border-[var(--color-border)] text-[var(--color-text)]'
                }`}
              >
                <span className="font-semibold">{l.name}</span>{' '}
                <span className="tabular-nums text-[var(--color-text-muted)]">
                  {l.elevation >= 0 ? '+' : ''}
                  {formatNumber(l.elevation, 2)}
                </span>
              </div>
            </Html>
          </group>
        )
      })}
    </group>
  )
}
