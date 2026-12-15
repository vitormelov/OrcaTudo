import { Html, Line } from '@react-three/drei'
import { SnapMarker } from '@/components/viewport/SnapMarker'
import { useEditorStore } from '@/store/editorStore'
import { distance2, rectangleFromCorners } from '@/geometry/polygon'
import { formatNumber } from '@/utils/format'
import type { Vec2 } from '@/types'
import { DIM_FIELDS, dimKind, typedPoint, useDimInput } from '@/modules/dimInput'
import { MEP_RUN_TOOL_IDS } from '@/data/mepCatalog'

const noRaycast = () => null
const ACCENT = '#2563eb'
const POLYGON_TOOLS = new Set(['paving.draw', 'floor.draw', 'slab.draw', 'site.draw', 'excavation.draw', 'locacao.draw'])
const CHAIN_TOOLS = new Set(['paving.draw', 'floor.draw', 'slab.draw', 'site.draw', 'excavation.draw', 'locacao.draw', 'road.draw', 'tapume.draw', ...MEP_RUN_TOOL_IDS, 'wall.draw', 'beam.draw'])

function DimLabel({
  at,
  text,
  editing,
  typed,
  field,
  hint,
}: {
  at: [number, number, number]
  text: string
  /** This dimension is the one being typed */
  editing?: boolean
  /** What was typed in it (kept when another field is being typed) */
  typed?: string
  field?: string
  /** Shows the "Tab" key hint */
  hint?: boolean
}) {
  return (
    <Html position={at} center zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
      {editing ? (
        <div className="flex items-center gap-1 whitespace-nowrap rounded-md border-2 border-[var(--color-accent)] bg-white px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-[var(--color-text)] shadow-md">
          <span className="text-[10px] font-medium text-[var(--color-text-muted)]">{field}</span>
          <span>{typed || <span className="text-[var(--color-text-muted)]">{text.replace(' m', '')}</span>}</span>
          <span className="inline-block h-3 w-px animate-pulse bg-[var(--color-accent)]" />
          <span>m</span>
          <span className="ml-1 rounded bg-[var(--color-bg)] px-1 text-[9px] font-medium text-[var(--color-text-muted)]">Enter</span>
        </div>
      ) : (
        <div
          className={`flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white shadow ${
            typed ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-text)]'
          }`}
        >
          {text}
          {hint && <span className="rounded bg-white/20 px-1 text-[9px]">Tab</span>}
        </div>
      )}
    </Html>
  )
}

function mid(a: Vec2, b: Vec2, y: number): [number, number, number] {
  return [(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2]
}

export function DraftPreview() {
  const draftVertices = useEditorStore((s) => s.draftVertices)
  const measurePoints = useEditorStore((s) => s.measurePoints)
  const mouseCursor = useEditorStore((s) => s.snapCursor)
  const activeToolId = useEditorStore((s) => s.activeToolId)
  const dimField = useDimInput((s) => s.field)
  const dimTexts = useDimInput((s) => s.texts)
  // Typed dimensions move the drawing's next point to the exact value.
  const kind = dimKind(activeToolId, draftVertices.length)
  const dimFrom = kind === 'rect' ? draftVertices[0] : draftVertices[draftVertices.length - 1]
  const typed = kind && dimFrom ? typedPoint(kind, dimFrom, mouseCursor, dimTexts) : null
  const snapCursor = typed ?? mouseCursor
  const labelProps = (i: number) =>
    kind
      ? {
          editing: dimField === i,
          typed: dimTexts[i],
          field: DIM_FIELDS[kind][i],
          hint: dimField === null && i === 0,
        }
      : {}
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const baseY =
    levels.find((l) => l.id === activeLevelId)?.elevation ?? levels[0]?.elevation ?? 0

  const lastDraft = draftVertices[draftVertices.length - 1]
  const lastMeasure = measurePoints.length === 1 ? measurePoints[0] : null
  const rubberFrom =
    activeToolId === 'measure'
      ? lastMeasure
      : CHAIN_TOOLS.has(activeToolId)
        ? lastDraft
        : null

  const roomCorner = activeToolId === 'room.draw' || activeToolId === 'site.rect' || activeToolId === 'excavation.rect' || activeToolId === 'paving.rect' || activeToolId === 'locacao.rect' || activeToolId === 'yard.estacionamento' ? draftVertices[0] : undefined
  const roomRect = roomCorner && snapCursor ? rectangleFromCorners(roomCorner, snapCursor) : null

  return (
    <group position={[0, baseY, 0]}>
      {draftVertices.map((v, i) => (
        <mesh key={`d-${i}`} position={[v[0], 0.05, v[1]]} raycast={noRaycast}>
          <sphereGeometry args={[0.08, 16, 16]} />
          <meshStandardMaterial color={ACCENT} emissive={ACCENT} emissiveIntensity={0.2} />
        </mesh>
      ))}

      {/* Walls already exist along the chain, so only the floor outline needs a polyline. */}
      {POLYGON_TOOLS.has(activeToolId) && draftVertices.length >= 2 && (
        <Line
          points={draftVertices.map((v) => [v[0], 0.04, v[1]] as [number, number, number])}
          color={ACCENT}
          lineWidth={2}
          raycast={noRaycast}
        />
      )}

      {POLYGON_TOOLS.has(activeToolId) && draftVertices.length >= 3 && (
        <Line
          points={[
            [lastDraft[0], 0.04, lastDraft[1]],
            [draftVertices[0][0], 0.04, draftVertices[0][1]],
          ]}
          color="#93c5fd"
          lineWidth={1}
          dashed
          dashSize={0.15}
          gapSize={0.1}
          raycast={noRaycast}
        />
      )}

      {roomRect && (
        <>
          <Line
            points={[...roomRect, roomRect[0]].map((v) => [v[0], 0.04, v[1]] as [number, number, number])}
            color={ACCENT}
            lineWidth={2}
            raycast={noRaycast}
          />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[...mid(roomRect[0], roomRect[2], 0.03)]} raycast={noRaycast}>
            <planeGeometry
              args={[
                Math.abs(roomRect[2][0] - roomRect[0][0]),
                Math.abs(roomRect[2][1] - roomRect[0][1]),
              ]}
            />
            <meshBasicMaterial color={ACCENT} transparent opacity={0.08} depthWrite={false} />
          </mesh>
          <DimLabel
            at={mid(roomRect[0], roomRect[1], 0.1)}
            text={`${formatNumber(distance2(roomRect[0], roomRect[1]))} m`}
            {...labelProps(0)}
          />
          <DimLabel
            at={mid(roomRect[1], roomRect[2], 0.1)}
            text={`${formatNumber(distance2(roomRect[1], roomRect[2]))} m`}
            {...labelProps(1)}
          />
        </>
      )}

      {measurePoints.map((v, i) => (
        <mesh key={`m-${i}`} position={[v[0], 0.06, v[1]]} raycast={noRaycast}>
          <sphereGeometry args={[0.07, 16, 16]} />
          <meshStandardMaterial color="#ea580c" />
        </mesh>
      ))}

      {measurePoints.length === 2 && (
        <>
          <Line
            points={[
              [measurePoints[0][0], 0.05, measurePoints[0][1]],
              [measurePoints[1][0], 0.05, measurePoints[1][1]],
            ]}
            color="#ea580c"
            lineWidth={2}
            raycast={noRaycast}
          />
          <DimLabel
            at={mid(measurePoints[0], measurePoints[1], 0.15)}
            text={`${formatNumber(distance2(measurePoints[0], measurePoints[1]))} m`}
          />
        </>
      )}

      <SnapMarker y={0} />

      {rubberFrom && snapCursor && (
        <>
          <Line
            points={[
              [rubberFrom[0], 0.04, rubberFrom[1]],
              [snapCursor[0], 0.04, snapCursor[1]],
            ]}
            color="#60a5fa"
            lineWidth={1.5}
            dashed
            dashSize={0.12}
            gapSize={0.08}
            raycast={noRaycast}
          />
          {distance2(rubberFrom, snapCursor) > 0.05 && (
            <DimLabel
              at={mid(rubberFrom, snapCursor, 0.15)}
              text={`${formatNumber(distance2(rubberFrom, snapCursor))} m`}
              {...(activeToolId === 'measure' ? {} : labelProps(0))}
            />
          )}
        </>
      )}
    </group>
  )
}
