import { useMemo } from 'react'
import { useEditorStore } from '@/store/editorStore'

/**
 * Soft tint only on inactive upper levels — no borders.
 * Active level is indicated by the LevelsMenu + dot grid, not a selection-like square.
 */
export function LevelPlanes() {
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)

  const others = useMemo(
    () => levels.filter((l) => l.id !== activeLevelId && l.index !== 0),
    [levels, activeLevelId],
  )

  if (others.length === 0) return null

  return (
    <group>
      {others.map((level) => (
        <mesh
          key={level.id}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, level.elevation + 0.001, 0]}
          raycast={() => null}
        >
          <planeGeometry args={[24, 24]} />
          <meshBasicMaterial
            color="#94a3b8"
            transparent
            opacity={0.04}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  )
}
