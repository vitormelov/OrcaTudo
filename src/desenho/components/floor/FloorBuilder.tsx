import { quantifyElement } from '@/engine/quantify'
import { isExisting } from '@/engine/existing'
import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { floorModule, getFloorProps } from '@/modules/floor'
import { floorsOfType, floorTypeProps, updateFloorsOfType, useFloorTypes, type FloorType } from '@/modules/floor/floorTypes'
import {
  addLayer,
  bareMembrane,
  finishOf,
  FLOOR_FINISHES,
  FLOOR_LAYERS,
  isFinish,
  LAYER_GROUPS,
  layerDef,
  moveLayer,
  SKIRTINGS,
  skirtingDef,
  usualSkirting,
  withFinish,
} from '@/modules/floor/layers'
import { setElementsProps } from '@/modules/typeLibrary'
import { lineFromCatalog } from '@/engine/quantify'
import { inputClass } from '@/components/ui/fields'
import { pricingFor, useEditorStore } from '@/store/editorStore'
import { useCatalogoEmpresa } from '@/sync/catalogoEmpresaStore'
import type { ElementRecord } from '@/types'
import { createId } from '@/utils/id'
import { formatCurrency } from '@/utils/format'
import { BuilderFrame, Button, caption, chip, ColorInput, heading } from '@/components/builder/BuilderFrame'
import { useFloorBuilder, type FloorTarget } from '@/components/floor/floorBuilderStore'
import { FloorPreview } from '@/components/floor/FloorPreview'
import { FLOOR_MODELS, thicknessText } from '@/components/floor/floorText'

export function FloorBuilder() {
  const target = useFloorBuilder((s) => s.target)
  if (!target) return null
  return createPortal(<Builder key={JSON.stringify(target)} target={target} />, document.body)
}

/** The floor the builder starts from. */
function startingFloor(target: FloorTarget): FloorType {
  if (target.kind === 'type') {
    const t = useFloorTypes.getState().types.find((x) => x.id === target.id)
    if (t) return structuredClone(t)
  }
  if (target.kind === 'floor') {
    const el = useEditorStore.getState().elements.find((e) => e.id === target.id)
    if (el) {
      const f = getFloorProps(el)
      return { id: createId(), name: '', layers: [...f.layers], color: f.color, skirting: f.skirting?.id ?? null }
    }
  }
  return { id: createId(), name: '', ...structuredClone(FLOOR_MODELS[0].type) }
}

/** Services of one m² of this floor, and one metre of its skirting, priced like the drawing. */
function useFloorCost(floor: FloorType, existing: unknown) {
  const budget = useEditorStore((s) => s.budget)
  const catalogo = useCatalogoEmpresa((s) => s.idx)
  return useMemo(() => {
    const catalog = pricingFor(budget).items
    const el: ElementRecord = {
      ...floorModule.create({ props: { ...floorTypeProps(floor), existing, skirting: null, vertices: [[0, 0], [1, 0], [1, 1], [0, 1]] } }),
      id: 'montador',
      meta: { createdAt: 0, updatedAt: 0 },
    }
    const lines = quantifyElement(floorModule, el, { elements: [el], catalog, levels: [], getRelated: () => [], getByHost: () => [] })
    const code = skirtingDef(floor.skirting)?.code
    const skirting = code && !isExisting(el, 'rodape') ? lineFromCatalog(catalog, code, 1, 'rodapé', el.id, el.type) : null
    return { lines, skirting, total: lines.reduce((s, l) => s + l.subtotal, 0) }
    // `catalogo`: prices change when the company's catalog arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floor, existing, budget, catalogo])
}

const NOT_STORED = 'O navegador não deixou guardar este piso: ele some quando você fechar a página'

function Builder({ target }: { target: FloorTarget }) {
  const close = useFloorBuilder((s) => s.close)
  const initial = useRef<FloorType>(null!)
  initial.current ??= startingFloor(target)
  const [floor, setFloor] = useState<FloorType>(initial.current)
  const [updateDrawn, setUpdateDrawn] = useState(true)
  const elements = useEditorStore((s) => s.elements)
  const typeCount = useFloorTypes((s) => s.types.length)
  const drawn = target.kind === 'type' ? floorsOfType(elements, target.id).length : 0
  const cost = useFloorCost(floor, target.kind === 'floor' ? elements.find((e) => e.id === target.id)?.props.existing : undefined)
  const finish = finishOf(floor.layers)
  const empty = floor.layers.length === 0

  const patch = (p: Partial<FloorType>) => setFloor((f) => ({ ...f, ...p }))
  const setLayers = (next: (layers: string[]) => string[]) => setFloor((f) => ({ ...f, layers: next(f.layers) }))
  const chooseFinish = (id: string | null) =>
    setFloor((f) => ({
      ...f,
      layers: withFinish(f.layers, id),
      color: layerDef(id ?? '')?.color ?? f.color,
      // The skirting goes along, unless another one was chosen.
      skirting: f.skirting === usualSkirting(finishOf(f.layers)) ? usualSkirting(id) : f.skirting,
    }))

  const save = (thenDraw: boolean) => {
    const store = useEditorStore.getState()
    const name = floor.name.trim()
    if (target.kind === 'floor') {
      const type = { ...floor, name }
      const stored = name ? useFloorTypes.getState().save(type) : true
      setElementsProps([target.id], () => ({ ...floorTypeProps(type), floorTypeId: name ? type.id : undefined }))
      store.notify(!stored ? NOT_STORED : name ? `Piso aplicado e salvo como “${name}”` : 'Piso aplicado')
      close()
      return
    }
    const type = { ...floor, name: name || `Piso ${typeCount + 1}` }
    const stored = useFloorTypes.getState().save(type)
    const updated = updateDrawn && drawn ? updateFloorsOfType(type) : 0
    if (thenDraw) {
      useFloorTypes.getState().setActive(type.id)
      if (store.activePackage !== 'arquitetura') store.setActivePackage('arquitetura')
      store.setActiveTool('floor.draw')
    }
    store.notify(
      !stored ? NOT_STORED : `“${type.name}” salvo${updated ? ` · ${updated} ${updated === 1 ? 'piso atualizado' : 'pisos atualizados'} no desenho` : ''}`,
    )
    close()
  }

  return (
    <BuilderFrame
      label="Montar piso"
      dirty={JSON.stringify(floor) !== JSON.stringify(initial.current)}
      onClose={close}
      note="Espessuras ampliadas para dar para ver as mantas"
      preview={(view) => <FloorPreview floor={floor} {...view} />}
      footer={(tryClose) => (
        <>
          {drawn > 0 && (
            <label className="mr-auto flex items-center gap-1.5 text-xs">
              <input type="checkbox" checked={updateDrawn} onChange={(e) => setUpdateDrawn(e.target.checked)} />
              {drawn === 1 ? 'Atualizar o piso já desenhado com ele' : `Atualizar os ${drawn} pisos já desenhados com ele`}
            </label>
          )}
          <Button onClick={tryClose}>Cancelar</Button>
          {target.kind === 'floor' ? (
            <Button primary disabled={empty} onClick={() => save(false)}>
              {floor.name.trim() ? 'Aplicar e salvar' : 'Aplicar neste piso'}
            </Button>
          ) : (
            <>
              <Button disabled={empty} onClick={() => save(false)}>
                Salvar
              </Button>
              <Button primary disabled={empty} onClick={() => save(true)}>
                Salvar e desenhar
              </Button>
            </>
          )}
        </>
      )}
    >
      <div>
        {target.kind === 'new' && (
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[var(--color-text-muted)]">Começar de:</span>
            {FLOOR_MODELS.map((m) => (
              <button key={m.label} type="button" onClick={() => patch(structuredClone(m.type))} className={chip(false)}>
                {m.label}
              </button>
            ))}
          </div>
        )}
        <label className={caption} htmlFor="piso-nome">
          {target.kind === 'floor' ? 'Nome (preencha se quiser salvar para reutilizar)' : 'Nome do piso'}
        </label>
        <input
          id="piso-nome"
          className={inputClass}
          value={floor.name}
          maxLength={60}
          placeholder="Ex.: Varanda com manta"
          onChange={(e) => patch({ name: e.target.value })}
        />
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Acabamento</h3>
          {finish && <ColorInput label="Cor do acabamento" value={floor.color} onChange={(color) => patch({ color })} />}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FLOOR_FINISHES.map((f) => (
            <button key={f.id} type="button" aria-pressed={finish === f.id} onClick={() => chooseFinish(f.id)} className={chip(finish === f.id)}>
              {f.label}
            </button>
          ))}
          <button type="button" aria-pressed={!finish} onClick={() => chooseFinish(null)} className={chip(!finish)}>
            Sem acabamento
          </button>
        </div>
      </section>

      <section>
        <h3 className={heading}>
          Camadas <span className="text-xs font-normal text-[var(--color-text-muted)]">de cima para baixo, {thicknessText(floor.layers)} no total</span>
        </h3>
        {empty && <p className="text-xs text-[var(--color-danger)]">Escolha ao menos uma camada ou um acabamento.</p>}
        <ol className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border)]">
          {floor.layers
            .map((id, i) => {
              const def = layerDef(id)!
              const top = isFinish(id)
              const act = 'rounded px-1.5 py-0.5 text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] disabled:opacity-30'
              return (
                <li key={`${i}-${id}`} className="flex items-center gap-2.5 border-b border-[var(--color-border)] px-3 py-1.5 last:border-b-0">
                  <span className="w-3 shrink-0 text-xs tabular-nums text-[var(--color-text-muted)]">{i + 1}</span>
                  <span className="h-4 w-4 shrink-0 rounded-[3px] border border-black/20" style={{ background: top ? floor.color : def.color }} />
                  <span className="min-w-0 flex-1 text-sm">{def.label}</span>
                  {!top && (
                    <>
                      <button type="button" aria-label={`Subir ${def.label}`} title="Subir" disabled={moveLayer(floor.layers, i, 1) === floor.layers} onClick={() => setLayers((l) => moveLayer(l, i, 1))} className={act}>
                        ↑
                      </button>
                      <button type="button" aria-label={`Descer ${def.label}`} title="Descer" disabled={i === 0} onClick={() => setLayers((l) => moveLayer(l, i, -1))} className={act}>
                        ↓
                      </button>
                    </>
                  )}
                  <button type="button" aria-label={`Tirar ${def.label}`} onClick={() => (top ? chooseFinish(null) : setLayers((l) => l.filter((_, k) => k !== i)))} className={act}>
                    Tirar
                  </button>
                </li>
              )
            })
            .reverse()}
        </ol>
        {bareMembrane(floor.layers) && (
          <p className="mt-2 text-xs text-amber-700">
            A manta asfáltica está sem argamassa por cima. Sem a proteção mecânica ou um contrapiso sobre ela, o piso não tem onde ser assentado.{' '}
            <button type="button" onClick={() => setLayers((l) => addLayer(l, 'mecanica'))} className="font-semibold underline">
              Pôr proteção mecânica
            </button>
          </p>
        )}
        <div className="mt-3 space-y-2">
          {LAYER_GROUPS.map((g) => (
            <div key={g.id}>
              <span className={caption}>{g.label}</span>
              <div className="flex flex-wrap gap-1.5">
                {FLOOR_LAYERS.filter((l) => l.group === g.id).map((l) => (
                  <button key={l.id} type="button" onClick={() => setLayers((all) => addLayer(all, l.id))} className={chip(false)}>
                    + {l.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h3 className={heading}>Rodapé</h3>
        <div className="flex flex-wrap gap-1.5">
          {SKIRTINGS.map((s) => (
            <button key={s.id} type="button" aria-pressed={floor.skirting === s.id} onClick={() => patch({ skirting: s.id })} className={chip(floor.skirting === s.id)}>
              {s.label}
            </button>
          ))}
          <button type="button" aria-pressed={!floor.skirting} onClick={() => patch({ skirting: null })} className={chip(!floor.skirting)}>
            Sem rodapé
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--color-text-muted)]">
          Entra onde o piso encontra uma parede, descontando as portas. No desenho, com o piso selecionado, você liga e desliga cada lado.
        </p>
      </section>

      <details className="text-xs">
        <summary className="cursor-pointer text-sm">
          <b className="font-semibold">Custo: {formatCurrency(cost.total)} por m²</b>
          {cost.skirting && <span> + {formatCurrency(cost.skirting.subtotal)} por metro de rodapé</span>}{' '}
          <span className="text-xs text-[var(--color-text-muted)]">sem BDI</span>
        </summary>
        <ul className="mt-2 space-y-1">
          {[...cost.lines, ...(cost.skirting ? [cost.skirting] : [])].map((l, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="min-w-0 text-[var(--color-text-muted)]">{l.description}</span>
              <span className="shrink-0 tabular-nums">
                {l.quantity > 1 && `${l.quantity} × `}{formatCurrency(l.unitPrice)}/{l.unit}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </BuilderFrame>
  )
}
