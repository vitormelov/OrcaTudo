import { useEffect, useMemo, useState } from 'react'
import { BuilderFrame, Button, chip, heading } from '@/components/builder/BuilderFrame'
import { ElementPreview } from '@/components/edit/ElementPreview'
import { useElementEditor } from '@/components/edit/elementEditorStore'
import { PropertyInput } from '@/components/ui/PropertyInput'
import { TextField } from '@/components/ui/fields'
import { registry } from '@/engine/registry'
import { getByHost, getRelated, quantifyElement } from '@/engine/quantify'
import { rememberProps } from '@/modules/sticky'
import { pricingFor, useEditorStore } from '@/store/editorStore'
import type { ElementRecord } from '@/types'
import { formatCurrency, formatNumber } from '@/utils/format'

/** Up to this many choices are shown side by side instead of in a list. */
const MAX_CHIPS = 5

/** Editar: the choices of a drawn element, with it turning on the side and its cost. */
export function ElementEditor() {
  const id = useElementEditor((s) => s.id)
  const element = useEditorStore((s) => (id ? s.elements.find((e) => e.id === id) : undefined))
  // It is gone (another drawing was opened): without this the drawing's keys would stay off.
  const missing = !!id && !element
  useEffect(() => {
    if (missing) useElementEditor.getState().close()
  }, [missing])
  return element ? <Dialog key={element.id} element={element} /> : null
}

function Dialog({ element }: { element: ElementRecord }) {
  const close = useElementEditor((s) => s.close)
  const elements = useEditorStore((s) => s.elements)
  const levels = useEditorStore((s) => s.levels)
  const budget = useEditorStore((s) => s.budget)
  const [draft, setDraft] = useState(element)
  const mod = registry.get(element.type)!

  const change = (patch: Record<string, unknown>) =>
    setDraft((d) => ({ ...d, props: { ...d.props, ...(mod.adjustProps?.(d, patch) ?? patch) } }))
  const changed = Object.keys(draft.props).filter((k) => JSON.stringify(draft.props[k]) !== JSON.stringify(element.props[k]))
  const dirty = changed.length > 0 || draft.name !== element.name

  const model = useMemo(() => elements.map((e) => (e.id === draft.id ? draft : e)), [elements, draft])
  const catalog = pricingFor(budget).items
  const costs = useMemo(() => {
    const lines = (el: ElementRecord, all: ElementRecord[]) => {
      try {
        return quantifyElement(mod, el, { elements: all, catalog, levels, getRelated: (i) => getRelated(all, i), getByHost: (i) => getByHost(all, i) })
      } catch {
        return []
      }
    }
    const sum = (l: ReturnType<typeof lines>) => l.reduce((s, x) => s + x.subtotal, 0)
    const now = lines(draft, model)
    return { lines: now, total: sum(now), before: sum(lines(element, elements)) }
  }, [mod, draft, model, element, elements, catalog, levels])

  const save = () => {
    const props = Object.fromEntries(changed.map((k) => [k, draft.props[k]]))
    // One undo step. The draft already went through adjustProps.
    useEditorStore.getState().updateElement(element.id, { name: draft.name, props })
    rememberProps(draft, changed)
    close()
  }

  const fields = mod.propertiesSchema.filter((f) => !f.showIf || f.showIf(draft, model))
  const roofed = draft.type === 'facility' && draft.props.construction === 'madeira'
  const diff = costs.total - costs.before

  return (
    <BuilderFrame
      label={`Editar ${element.name}`}
      dirty={dirty}
      onClose={close}
      peelLabel={roofed ? 'Sem telhado' : null}
      preview={({ spin, peel }) => <ElementPreview element={draft} spin={spin} roofless={roofed && peel} />}
      footer={(tryClose) => (
        <>
          <span className="mr-auto text-sm">
            Custo: <b className="tabular-nums">{formatCurrency(costs.total)}</b>
            {Math.abs(diff) >= 0.01 && (
              <span className="ml-2 text-xs tabular-nums text-[var(--color-text-muted)]">
                {diff > 0 ? '+' : '−'} {formatCurrency(Math.abs(diff))}
              </span>
            )}
          </span>
          <Button onClick={tryClose}>Cancelar</Button>
          <Button primary disabled={!dirty} onClick={save}>
            Salvar
          </Button>
        </>
      )}
    >
      <div>
        <h2 className="mb-3 text-lg font-semibold">Editar {mod.label.toLowerCase()}</h2>
        <p className={heading}>Nome</p>
        <TextField value={draft.name} onCommit={(name) => setDraft((d) => ({ ...d, name }))} />
      </div>

      {fields.map((field) => {
        const value = draft.props[field.key] ?? mod.defaultProps[field.key]
        const options = field.type === 'select' ? ((typeof field.options === 'function' ? field.options(draft) : field.options) ?? []) : []
        return (
          <div key={field.key} role="group" aria-label={field.label}>
            <p className={heading}>
              {field.label}
              {field.unit ? ` (${field.unit})` : ''}
            </p>
            {options.length > 0 && options.length <= MAX_CHIPS ? (
              <div className="flex flex-wrap gap-1.5">
                {options.map((o) => (
                  <button key={o.value} type="button" aria-pressed={String(value) === o.value} onClick={() => change({ [field.key]: o.value })} className={chip(String(value) === o.value)}>
                    {o.label}
                  </button>
                ))}
              </div>
            ) : (
              <PropertyInput field={field} element={draft} value={value} onChange={(v) => change({ [field.key]: v })} />
            )}
          </div>
        )
      })}

      {costs.lines.length > 0 && (
        <div>
          <p className={heading}>O que entra no custo</p>
          <ul className="divide-y divide-[var(--color-border)] text-xs">
            {costs.lines.map((l, i) => (
              <li key={`${l.code}-${i}`} className="flex items-baseline justify-between gap-3 py-1.5">
                <span className="min-w-0">
                  {l.description}
                  <span className="block text-[var(--color-text-muted)]">
                    {formatNumber(l.quantity)} {l.unit} × {formatCurrency(l.unitPrice)}
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">{formatCurrency(l.subtotal)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </BuilderFrame>
  )
}
