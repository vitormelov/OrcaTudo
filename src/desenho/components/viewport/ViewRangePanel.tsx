import { useEffect, useRef, useState } from 'react'
import { useEditorStore } from '@/store/editorStore'
import type { ViewRange } from '@/types'
import {
  matchingPreset,
  normalizeRange,
  presetRange,
  VIEW_RANGE_PRESETS,
  viewRangeOf,
} from '@/modules/viewRange'

const FIELDS: { key: keyof ViewRange; n: number; label: string; color: string; hint: string }[] = [
  { key: 'top', n: 1, label: 'Topo', color: '#dc2626', hint: 'Acima disso nada aparece' },
  { key: 'cut', n: 2, label: 'Plano de corte', color: '#dc2626', hint: 'O que ele corta, ou está abaixo dele, aparece normal' },
  { key: 'bottom', n: 3, label: 'Inferior', color: '#2563eb', hint: 'Até onde vai a parte normal da vista' },
  { key: 'depth', n: 4, label: 'Profundidade', color: '#ea580c', hint: 'Entre o inferior e ela: aparece clarinho' },
]

const fmt = (v: number) => v.toFixed(2).replace('.', ',')

/** Botão "Faixa" da planta + painel rápido (predefinições e as 4 alturas). */
export function ViewRangeButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false)
  const levels = useEditorStore((s) => s.levels)
  const activeLevelId = useEditorStore((s) => s.activeLevelId)
  const viewRanges = useEditorStore((s) => s.viewRanges)
  const level = levels.find((l) => l.id === activeLevelId) ?? levels[0]
  const range = viewRangeOf(activeLevelId, levels, viewRanges)
  const preset = level ? matchingPreset(range, level, levels) : null
  const label = preset ? VIEW_RANGE_PRESETS.find((p) => p.id === preset)!.label : 'personalizada'
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open])

  if (!level) return null
  return (
    <div ref={box} className="md:relative">
      <button
        type="button"
        className={`${className} ${open ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]' : ''}`}
        onClick={() => setOpen((o) => !o)}
        title="Faixa da vista: até que altura a planta corta e o que aparece abaixo"
      >
        Faixa: {label}
      </button>
      {open && <ViewRangePanel levelId={level.id} range={range} preset={preset} />}
    </div>
  )
}

function ViewRangePanel({ levelId, range, preset }: { levelId: string; range: ViewRange; preset: string | null }) {
  const levels = useEditorStore((s) => s.levels)
  const setViewRange = useEditorStore((s) => s.setViewRange)
  const level = levels.find((l) => l.id === levelId)!

  const change = (key: keyof ViewRange, value: number) => setViewRange(levelId, normalizeRange({ ...range, [key]: value }, key))
  const applyToAll = () => {
    for (const l of levels) if (l.id !== levelId) setViewRange(l.id, { ...range })
    useEditorStore.getState().notify('Faixa da vista aplicada a todos os pavimentos')
  }

  return (
    <div
      className="absolute right-0 top-full z-40 mt-2 w-[400px] rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-3 text-xs shadow-[var(--shadow-md)]"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-sm font-semibold">Faixa da vista</span>
        <span className="text-[var(--color-text-muted)]">Planta de {level.name} · alturas a partir do piso</span>
      </div>

      <div className="mb-3 flex gap-1.5">
        {VIEW_RANGE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            title={p.hint}
            onClick={() => setViewRange(levelId, presetRange(p.id, level, levels))}
            className={`flex-1 rounded-[var(--radius-sm)] border px-2 py-1.5 font-medium transition ${
              preset === p.id
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'border-[var(--color-border)] hover:bg-[var(--color-bg)]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex gap-3">
        <RangeDiagram range={range} storyHeight={level.height} />
        <div className="flex flex-1 flex-col justify-between gap-1.5">
          {FIELDS.map((f) => (
            <label key={f.key} className="flex items-center gap-2" title={f.hint}>
              <span
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px] font-bold"
                style={{ borderColor: f.color, color: f.color }}
              >
                {f.n}
              </span>
              <span className="flex-1">{f.label}</span>
              <MeterInput value={range[f.key]} onChange={(v) => change(f.key, v)} />
            </label>
          ))}
        </div>
      </div>

      <p className="mt-3 leading-relaxed text-[var(--color-text-muted)]">
        <b className="text-[var(--color-text)]">Normal</b>: o que o corte (2) pega e o que está abaixo dele até o inferior (3).{' '}
        <b className="text-[var(--color-text)]">Clarinho</b>: acima do corte até o topo (1) e abaixo do inferior até a
        profundidade (4). Ex.: corte <b>0,10</b> = 10 cm acima do piso, <b>-0,10</b> = 10 cm abaixo.
      </p>
      {levels.length > 1 && (
        <button type="button" onClick={applyToAll} className="mt-2 text-[var(--color-accent)] underline">
          Usar esta faixa em todos os pavimentos
        </button>
      )}
    </div>
  )
}

/** Number field in meters that accepts comma, with ▲▼ of 5 cm; applies as you type. */
function MeterInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(fmt(value))
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    if (!focused) setText(fmt(value))
  }, [value, focused])
  const step = (d: number) => onChange(Math.round((value + d) * 100) / 100)
  return (
    <span className="flex items-center rounded-[var(--radius-sm)] border border-[var(--color-border)]">
      <button type="button" className="px-1.5 py-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]" onClick={() => step(-0.05)} title="-5 cm">
        −
      </button>
      <input
        value={text}
        onFocus={(e) => {
          setFocused(true)
          e.currentTarget.select()
        }}
        onBlur={() => {
          setFocused(false)
          setText(fmt(value))
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            step(0.05)
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            step(-0.05)
          }
          e.stopPropagation()
        }}
        onChange={(e) => {
          setText(e.target.value)
          const v = Number(e.target.value.replace(',', '.'))
          if (e.target.value.trim() !== '' && e.target.value.trim() !== '-' && Number.isFinite(v)) onChange(v)
        }}
        className="w-14 bg-transparent py-1 text-center tabular-nums outline-none"
      />
      <button type="button" className="px-1.5 py-1 text-[var(--color-text-muted)] hover:text-[var(--color-text)]" onClick={() => step(0.05)} title="+5 cm">
        +
      </button>
      <span className="pr-1.5 text-[var(--color-text-muted)]">m</span>
    </span>
  )
}

/** Side view of the story with the four lines (like Revit's sample, simplified). */
function RangeDiagram({ range, storyHeight }: { range: ViewRange; storyHeight: number }) {
  const W = 120
  const Hpx = 150
  const lo = Math.max(Math.min(range.depth, -0.5), -3.5)
  const hi = Math.max(range.top, storyHeight) + 0.3
  const y = (v: number) => 8 + ((hi - Math.max(lo, Math.min(hi, v))) / (hi - lo)) * (Hpx - 16)
  const clipped = (v: number) => v < lo
  const line = (v: number, color: string, n: number, dash = '4 3') => (
    <g key={n}>
      <line x1={4} x2={W - 18} y1={y(v)} y2={y(v)} stroke={color} strokeWidth={1.3} strokeDasharray={dash} />
      <circle cx={W - 10} cy={y(v)} r={6} fill="white" stroke={color} />
      <text x={W - 10} y={y(v) + 3} textAnchor="middle" fontSize={8} fontWeight={700} fill={color}>
        {n}
      </text>
      {clipped(v) && (
        <text x={W - 24} y={y(v) - 2} textAnchor="end" fontSize={8} fill={color}>
          ↓ {fmt(v)}
        </text>
      )}
    </g>
  )
  return (
    <svg width={W} height={Hpx} className="shrink-0 rounded-[var(--radius-sm)] bg-[var(--color-bg)]">
      {/* ground below the floor */}
      <rect x={0} y={y(0)} width={W} height={Hpx - y(0)} fill="#f5efe0" />
      {/* light zones: above the cut up to the top, below the bottom down to the depth */}
      <rect x={4} y={y(range.top)} width={W - 22} height={Math.max(0, y(range.cut) - y(range.top))} fill="#94a3b8" opacity={0.18} />
      <rect x={4} y={y(range.bottom)} width={W - 22} height={Math.max(0, y(range.depth) - y(range.bottom))} fill="#ea580c" opacity={0.15} />
      {/* normal zone */}
      <rect x={4} y={y(range.cut)} width={W - 22} height={Math.max(0, y(range.bottom) - y(range.cut))} fill="#3b82f6" opacity={0.18} />
      {/* story: floor slab, column and the slab above */}
      <rect x={0} y={y(0)} width={W} height={3} fill="#9ca3af" />
      <rect x={0} y={y(storyHeight)} width={W} height={4} fill="#9ca3af" />
      <rect x={22} y={y(storyHeight)} width={10} height={y(0) - y(storyHeight)} fill="#d1d5db" />
      <text x={36} y={y(0) - 3} fontSize={8} fill="#6b7280">
        piso 0,00
      </text>
      {line(range.depth, '#ea580c', 4)}
      {line(range.bottom, '#2563eb', 3)}
      {line(range.cut, '#dc2626', 2, '6 2')}
      {line(range.top, '#dc2626', 1)}
    </svg>
  )
}
