import { useState } from 'react'
import type { ElementRecord } from '@/types'
import { NumberField } from '@/components/ui/fields'
import { copySet, repeatCopies, startCopyPlacement } from '@/modules/copy'
import { useEditorStore } from '@/store/editorStore'
import {
  addBeamsBetween,
  addFootingsUnder,
  addSlabOver,
  connectionsOf,
  isMovable,
} from '@/modules/structure/connections'

const STRUCTURAL = new Set(['column', 'beam', 'slab', 'footing'])

const card = 'rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3'
const hint = 'mb-2 text-[11px] leading-snug text-[var(--color-text-muted)]'
const action =
  'rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]'

function Chips({ label, items }: { label: string; items: ElementRecord[] }) {
  const selectOne = useEditorStore((s) => s.selectOne)
  return (
    <div className="flex flex-wrap items-center gap-1 py-0.5 text-xs">
      <span className="w-14 shrink-0 text-[var(--color-text-muted)]">{label}</span>
      {items.length === 0 ? (
        <span className="text-[var(--color-text-muted)]">—</span>
      ) : (
        items.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => selectOne(e.id)}
            className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[var(--color-accent)] hover:underline"
          >
            {e.name}
          </button>
        ))
      )}
    </div>
  )
}

/** What a structural element is connected to, plus one-click ways to connect it. */
export function ConnectionsCard({ element, elements }: { element: ElementRecord; elements: ElementRecord[] }) {
  if (!STRUCTURAL.has(element.type)) return null
  const c = connectionsOf(element, elements)
  return (
    <div className={card}>
      <p className="mb-1 text-xs font-semibold text-[var(--color-text)]">Conexões</p>
      <p className={hint}>
        Peças que se encostam ficam conectadas e se movem juntas: arraste o pilar e a sapata, as pontas das
        vigas e os cantos das lajes vão junto.
      </p>
      {element.type === 'column' && (
        <>
          <Chips label="Fundação" items={c.footing ? [c.footing] : []} />
          {c.piles.length > 0 && <Chips label="Estacas" items={c.piles} />}
          <Chips label="Vigas" items={c.beams} />
          <Chips label="Lajes" items={c.slabs} />
          {!c.footing && (
            <button type="button" className={`${action} mt-2 w-full`} onClick={() => addFootingsUnder([element])}>
              + Criar fundação embaixo
            </button>
          )}
        </>
      )}
      {element.type === 'footing' && (
        <>
          <Chips label="Pilar" items={c.column ? [c.column] : []} />
          {c.piles.length > 0 && <Chips label="Estacas" items={c.piles} />}
        </>
      )}
      {element.type === 'beam' && (
        <>
          <Chips label="Apoios" items={c.columns} />
          <Chips label="Lajes" items={c.slabs} />
          {c.columns.length < 2 && (
            <p className="mt-1 text-[11px] text-[var(--color-warning,#b45309)]">
              {c.columns.length === 0 ? 'Nenhuma ponta' : 'Só uma ponta'} apoiada em pilar.
            </p>
          )}
        </>
      )}
      {element.type === 'slab' && (
        <>
          <Chips label="Pilares" items={c.columns} />
          <Chips label="Vigas" items={c.beams} />
        </>
      )}
    </div>
  )
}

/** Several columns selected: build the structure around them in one click each. */
export function ColumnsBatchCard({ selected }: { selected: ElementRecord[] }) {
  const columns = selected.filter((e) => e.type === 'column')
  if (columns.length < 2) return null
  return (
    <div className={card}>
      <p className="mb-1 text-xs font-semibold text-[var(--color-text)]">Conectar {columns.length} pilares</p>
      <p className={hint}>
        Cria as peças já conectadas aos pilares. As vigas ligam pilares vizinhos alinhados (mesmo X ou mesmo Y);
        a laje cobre o contorno dos pilares.
      </p>
      <div className="flex flex-col gap-1.5">
        <button type="button" className={action} onClick={() => addBeamsBetween(columns)}>
          Vigas entre os pilares
        </button>
        <button type="button" className={action} onClick={() => addSlabOver(columns)}>
          Laje sobre os pilares
        </button>
        <button type="button" className={action} onClick={() => addFootingsUnder(columns)}>
          Fundação sob cada pilar
        </button>
      </div>
    </div>
  )
}

/** Copies of the selection: by clicking, or repeated in a line. */
export function CopiesCard({ ids }: { ids: string[] }) {
  const elements = useEditorStore((s) => s.elements)
  const [count, setCount] = useState(3)
  const [step, setStep] = useState<[number, number]>([3, 0])
  const movable = ids.filter((id) => {
    const el = elements.find((e) => e.id === id)
    return el ? isMovable(el) : false
  })
  if (!movable.length) return null
  const attached = copySet(movable, elements).length - movable.length
  return (
    <div className={card}>
      <p className="mb-1 text-xs font-semibold text-[var(--color-text)]">Cópias</p>
      <p className={hint}>
        {attached > 0
          ? `Cada cópia leva junto ${attached} peça(s) conectada(s) (fundação, estacas, portas…).`
          : 'Crie quantas cópias quiser.'}{' '}
        Atalhos: Ctrl+D, ou Ctrl+C e Ctrl+V.
      </p>
      <button
        type="button"
        onClick={() => startCopyPlacement(movable)}
        className="mb-2 w-full rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
      >
        Copiar e clicar onde colocar
      </button>
      <p className="mb-1 text-[11px] font-medium text-[var(--color-text-muted)]">Ou repetir em linha</p>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-[11px] text-[var(--color-text-muted)]">
          Cópias
          <NumberField value={count} min={1} max={100} step={1} onCommit={(n) => setCount(Math.round(n))} />
        </label>
        <label className="text-[11px] text-[var(--color-text-muted)]">
          Passo X (m)
          <NumberField value={step[0]} min={-100} max={100} step={0.05} onCommit={(v) => setStep([v, step[1]])} />
        </label>
        <label className="text-[11px] text-[var(--color-text-muted)]">
          Passo Y (m)
          <NumberField value={step[1]} min={-100} max={100} step={0.05} onCommit={(v) => setStep([step[0], v])} />
        </label>
      </div>
      <button type="button" className={`${action} mt-2 w-full`} onClick={() => repeatCopies(movable, count, step)}>
        Criar {count} cópia{count > 1 ? 's' : ''} em linha
      </button>
    </div>
  )
}
