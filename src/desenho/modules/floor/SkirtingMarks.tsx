import { Html, Line } from '@react-three/drei'
import type { SyntheticEvent } from 'react'
import type { Vec2 } from '@/types'
import { toggleSkirting } from '@/modules/floor'

interface Side {
  index: number
  a: Vec2
  b: Vec2
  length: number
  inward: Vec2
  wall: boolean
  mark?: boolean
  skirting: { from: number; to: number; inset: number }[]
}

const stop = (e: SyntheticEvent) => e.stopPropagation()

/** On the selected floor: each side marked with or without skirting; a click changes it. */
export function SkirtingMarks({ id, sides, y }: { id: string; sides: Side[]; y: number }) {
  return (
    <>
      {sides.map((s) => {
        if (s.length < 0.05) return null
        const on = s.mark ?? s.wall
        const at = (t: number, inset = 0): [number, number, number] => [
          s.a[0] + ((s.b[0] - s.a[0]) * t) / s.length + s.inward[0] * inset,
          y,
          s.a[1] + ((s.b[1] - s.a[1]) * t) / s.length + s.inward[1] * inset,
        ]
        const inset = (s.skirting[0]?.inset ?? 0) + 0.06
        return (
          <group key={s.index}>
            {on
              ? s.skirting.map((p, k) => (
                  <Line key={k} points={[at(p.from, inset), at(p.to, inset)]} color="#2563eb" lineWidth={4} depthTest={false} renderOrder={8} raycast={() => null} />
                ))
              : (
                  <Line points={[at(0, inset), at(s.length, inset)]} color="#94a3b8" lineWidth={2} dashed dashSize={0.12} gapSize={0.1} depthTest={false} renderOrder={8} raycast={() => null} />
                )}
            <Html position={at(s.length / 2, inset + 0.12)} center zIndexRange={[12, 0]}>
              <button
                type="button"
                onPointerDown={stop}
                onPointerUp={stop}
                onClick={(e) => {
                  e.stopPropagation()
                  toggleSkirting(id, s.index)
                }}
                aria-pressed={on}
                title={on ? 'Clique para tirar o rodapé deste lado' : 'Clique para pôr rodapé neste lado'}
                className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow ${
                  on ? 'border-[#2563eb] bg-[#2563eb] text-white' : 'border-slate-300 bg-white text-slate-500'
                }`}
              >
                {s.index + 1} {on ? 'Com rodapé' : 'Sem rodapé'}
              </button>
            </Html>
          </group>
        )
      })}
    </>
  )
}
