import type { PropertyField } from '@/engine/types'
import type { ElementRecord } from '@/types'
import { inputClass, NumberField } from '@/components/ui/fields'

/** The input of one characteristic of an element (panel and edit dialog). */
export function PropertyInput({
  field,
  element,
  value,
  onChange,
}: {
  field: PropertyField
  element: ElementRecord
  value: unknown
  onChange: (value: string | number) => void
}) {
  if (field.type === 'select') {
    return (
      <select aria-label={field.label} className={inputClass} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)}>
        {(typeof field.options === 'function' ? field.options(element) : field.options)?.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    )
  }
  if (field.type === 'color') {
    return (
      <input
        type="color"
        aria-label={field.label}
        className="h-9 w-full cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white"
        value={String(value ?? '#cccccc')}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }
  return <NumberField ariaLabel={field.label} value={Number(value ?? 0)} min={field.min} max={field.max} step={field.step ?? 0.01} onCommit={onChange} />
}
