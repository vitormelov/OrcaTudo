import { useState } from 'react'
import { createPortal } from 'react-dom'
import { applyCalibration, useUnderlayTool } from '@/modules/underlay/tools'

/** Asks the real length of the two points picked on the base (Calibrar escala). */
export function CalibrateDialog() {
  const calibration = useUnderlayTool((s) => s.calibration)
  const setCalibration = useUnderlayTool((s) => s.setCalibration)
  const [value, setValue] = useState('')
  const [unit, setUnit] = useState<'cm' | 'm'>('cm')
  if (!calibration) return null

  const now = unit === 'cm' ? calibration.measured * 100 : calibration.measured
  const submit = () => {
    const v = Number(value.replace(',', '.'))
    if (!(v > 0)) return
    applyCalibration(unit === 'cm' ? v / 100 : v)
    setValue('')
  }
  const cancel = () => {
    setCalibration(null)
    setValue('')
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={cancel}>
      <form
        className="w-[320px] rounded-[var(--radius-lg)] bg-white p-4 shadow-[var(--shadow-md)]"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <p className="text-sm font-semibold">Qual é a medida real?</p>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          Digite quanto mede de verdade o trecho que você clicou (ex.: a largura da viga). Hoje ele está com{' '}
          {now.toFixed(unit === 'cm' ? 1 : 3).replace('.', ',')} {unit}.
        </p>
        <div className="mt-3 flex gap-2">
          <input
            autoFocus
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') cancel()
            }}
            placeholder={unit === 'cm' ? 'ex.: 50' : 'ex.: 0,50'}
            className="min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-accent)]"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as 'cm' | 'm')}
            className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 text-sm"
          >
            <option value="cm">cm</option>
            <option value="m">m</option>
          </select>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={cancel} className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium">
            Cancelar
          </button>
          <button type="submit" className="rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white">
            Aplicar (1:1)
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
