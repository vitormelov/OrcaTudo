import { useMemo, useState, type ReactNode } from 'react'
import { registry } from '@/engine/registry'
import { pricingFor, useEditorStore } from '@/store/editorStore'
import { formatArea, formatCurrency, formatLength, formatNumber } from '@/utils/format'
import { polygonArea, polygonPerimeter } from '@/geometry/polygon'
import { getFloorProps } from '@/modules/floor'
import { getWallProps, openingGaps, openingRange, wallLength } from '@/geometry/wall'
import { getCeilingProps } from '@/modules/ceiling'
import { getOpeningProps, setOpeningGap } from '@/modules/door'
import {
  columnCandidates,
  connectFooting,
  footingFootprint,
  footingMeasures,
  getFootingProps,
} from '@/modules/structure/footing'
import { fitBlockToPiles, insideBy, MAX_PILES } from '@/modules/structure/footingGeometry'
import {
  getPileProps,
  layoutPiles,
  pileHost,
  pileMeasures,
  pileOffset,
  repeatPile,
} from '@/modules/structure/pile'
import { PILE_DIAMETERS } from '@/data/costCatalog'
import { UnderlayCard } from '@/components/layout/UnderlayCard'
import { ColumnsBatchCard, ConnectionsCard } from '@/components/layout/ConnectionsCard'
import { COLUMN_FACES, COLUMN_FINISHES, columnMeasures, DEFAULT_FINISH_COLOR, FINISH_PRESETS, finishColor, type ColumnFinish } from '@/modules/structure/column'
import { faceLayers } from '@/modules/finishes'
import { hasFaceBands, WALL_FACES, wallFinishes, wallNetArea } from '@/modules/wall'
import { WallBuildCard } from '@/components/wall/WallBuildCard'
import { FloorBuildCard } from '@/components/floor/FloorBuildCard'
import { BEAM_FACES, beamMeasures } from '@/modules/structure/beam'
import { excavationMeasures, excavationLevels } from '@/modules/site/excavation'
import { getFacilityProps, getLocacaoProps, getRoadProps } from '@/modules/site/canteiro'
import { slabMeasures } from '@/modules/structure/slab'
import { siteMeasures } from '@/modules/site'
import { tapumeMeasures } from '@/modules/site/tapume'
import { NumberField, TextField, inputClass } from '@/components/ui/fields'
import { CompositionRow, costByType, TypeSplitBar } from '@/components/budget/CompositionRow'
import { CATEGORY_LABELS } from '@/data/costCatalog'
import type { ElementRecord, Vec2 } from '@/types'

type Tab = 'traits' | 'cost'

/** Right panel: the selected element's characteristics and, separately, its cost breakdown. */
export function SidePanel() {
  const [tab, setTab] = useState<Tab>('traits')

  return (
    <aside className="flex h-full w-[360px] shrink-0 flex-col border-l border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="flex border-b border-[var(--color-border)]">
        <TabButton active={tab === 'traits'} onClick={() => setTab('traits')}>
          Características
        </TabButton>
        <TabButton active={tab === 'cost'} onClick={() => setTab('cost')}>
          Custo
        </TabButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === 'traits' ? (
          <CharacteristicsPanel onShowCost={() => setTab('cost')} />
        ) : (
          <ElementCostPanel />
        )}
      </div>
      <BudgetLink />
    </aside>
  )
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 py-3 text-sm font-medium transition-colors duration-[var(--transition)] ${
        active
          ? 'border-b-2 border-[var(--color-accent)] text-[var(--color-text)]'
          : 'border-b-2 border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
      }`}
    >
      {children}
    </button>
  )
}

function Label({ children }: { children: ReactNode }) {
  return (
    <label className="mb-1.5 block text-xs font-medium text-[var(--color-text-muted)]">
      {children}
    </label>
  )
}

function CharacteristicsPanel({ onShowCost }: { onShowCost: () => void }) {
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const elements = useEditorStore((s) => s.elements)
  const levels = useEditorStore((s) => s.levels)
  const lineItems = useEditorStore((s) => s.summary.lineItems)
  const updateElementProps = useEditorStore((s) => s.updateElementProps)
  const updateElement = useEditorStore((s) => s.updateElement)
  const updateElementPlacement = useEditorStore((s) => s.updateElementPlacement)
  const deleteSelected = useEditorStore((s) => s.deleteSelected)
  const selectedUnderlayId = useEditorStore((s) => s.selectedUnderlayId)

  const selected = elements.filter((e) => selectedIds.includes(e.id))
  const element = selected.length === 1 ? selected[0] : undefined
  const liveStats = useMemo(
    () => (element ? computeLiveStats(element, elements) : []),
    [element, elements],
  )

  const costOf = (ids: string[]) =>
    lineItems.filter((i) => i.elementId && ids.includes(i.elementId)).reduce((a, i) => a + i.subtotal, 0)

  if (selected.length === 0 && selectedUnderlayId) return <UnderlayCard />
  if (selected.length === 0) {
    return (
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-[var(--color-text-muted)]">
        <p>Selecione um elemento no viewport para ver suas características.</p>
        <QuickStart />
      </div>
    )
  }

  if (!element) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold">{selected.length} elementos selecionados</p>
        <ul className="text-sm text-[var(--color-text-muted)]">
          {selected.map((e) => (
            <li key={e.id}>{e.name}</li>
          ))}
        </ul>
        <CostBadge value={costOf(selectedIds)} onClick={onShowCost} />
        <ColumnsBatchCard selected={selected} />
        <p className="text-[11px] text-[var(--color-text-muted)]">Arraste qualquer um deles para mover a seleção inteira · Copiar (CO) faz cópias.</p>
        <button
          type="button"
          onClick={deleteSelected}
          className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-danger)] hover:bg-red-50"
        >
          Apagar seleção
        </button>
      </div>
    )
  }

  const mod = registry.get(element.type)
  const schema = mod?.propertiesSchema ?? []
  const placement = element.placement ?? { levelId: levels[0]?.id ?? '', offset: 0 }
  const level = levels.find((l) => l.id === placement.levelId)
  const worldElev = (level?.elevation ?? 0) + (placement.offset ?? 0)
  const isHosted = Boolean(element.relations.hostId)

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Label>Nome</Label>
        <TextField value={element.name} onCommit={(name) => updateElement(element.id, { name })} />
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">{mod?.label ?? element.type}</p>
      </div>

      <CostBadge value={costOf([element.id])} onClick={onShowCost} />

      {liveStats.length > 0 && (
        <div className="rounded-[var(--radius-md)] bg-[var(--color-bg)] px-3 py-2.5">
          {liveStats.map((s) => (
            <div key={s.label} className="flex justify-between gap-2 py-0.5 text-sm">
              <span className="text-[var(--color-text-muted)]">{s.label}</span>
              <span className="text-right font-medium tabular-nums">{s.value}</span>
            </div>
          ))}
        </div>
      )}

      {element.type === 'footing' && <FootingColumnLink footing={element} elements={elements} />}
      <ConnectionsCard element={element} elements={elements} />

      {schema.filter((field) => !field.showIf || field.showIf(element, elements)).map((field) => {
        // Elements saved before a field existed fall back to the module default (not 0).
        const value = element.props[field.key] ?? mod?.defaultProps[field.key]
        return (
          <div key={field.key}>
            <Label>
              {field.label}
              {field.unit ? ` (${field.unit})` : ''}
            </Label>
            {field.type === 'select' ? (
              <select
                className={inputClass}
                value={String(value ?? '')}
                onChange={(e) =>
                  updateElementProps(element.id, { [field.key]: e.target.value })
                }
              >
                {(typeof field.options === 'function' ? field.options(element) : field.options)?.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : field.type === 'color' ? (
              <input
                type="color"
                className="h-9 w-full cursor-pointer rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white"
                value={String(value ?? '#cccccc')}
                onChange={(e) =>
                  updateElementProps(element.id, { [field.key]: e.target.value })
                }
              />
            ) : (
              <NumberField
                value={Number(value ?? 0)}
                min={field.min}
                max={field.max}
                step={field.step ?? 0.01}
                onCommit={(n) => updateElementProps(element.id, { [field.key]: n })}
              />
            )}
          </div>
        )
      })}

      {isHosted && <OpeningPosition element={element} elements={elements} />}
      {element.type === 'footing' && <BlockPiles footing={element} elements={elements} />}
      {element.type === 'pile' && <PileEditor pile={element} elements={elements} />}
      {element.type === 'column' && <ColumnFinishes column={element} elements={elements} />}
      {element.type === 'floor' && <FloorBuildCard floor={element} elements={elements} />}
      {element.type === 'wall' && <WallBuildCard wall={element} elements={elements} />}
      {element.type === 'wall' && !hasFaceBands(element) && <WallFinishes wall={element} elements={elements} />}
      {element.type === 'beam' && <BeamFinishes beam={element} />}

      {!isHosted && (
        <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3">
          <p className="mb-2 text-xs font-semibold text-[var(--color-text)]">Pavimento</p>
          <Label>Nível</Label>
          <select
            className={`${inputClass} mb-3`}
            value={placement.levelId}
            onChange={(e) => updateElementPlacement(element.id, { levelId: e.target.value })}
          >
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({formatNumber(l.elevation)} m)
              </option>
            ))}
          </select>
          <Label>Offset do nível (m)</Label>
          <NumberField
            value={placement.offset ?? 0}
            step={0.05}
            min={-5}
            max={10}
            onCommit={(offset) => updateElementPlacement(element.id, { offset })}
          />
          <p className="mt-2 text-[11px] text-[var(--color-text-muted)]">
            Elevação absoluta: {formatNumber(worldElev)} m
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={deleteSelected}
        className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-danger)] transition hover:bg-red-50"
      >
        Apagar {mod?.label.toLowerCase() ?? 'elemento'}
      </button>
    </div>
  )
}

/** Connects the footing to a column of the same level (nearest first). */
const smallInput =
  'w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-2 py-1 text-xs tabular-nums outline-none focus:border-[var(--color-accent)]'

/** The block's piles: list, settings for new ones, and shortcuts to place or lay them out. */
function BlockPiles({ footing, elements }: { footing: ElementRecord; elements: ElementRecord[] }) {
  const defaults = useEditorStore((s) => s.pileDefaults)
  const setPileDefaults = useEditorStore((s) => s.setPileDefaults)
  const setActiveTool = useEditorStore((s) => s.setActiveTool)
  const activeToolId = useEditorStore((s) => s.activeToolId)
  const selectOne = useEditorStore((s) => s.selectOne)
  const updateElementProps = useEditorStore((s) => s.updateElementProps)
  const [count, setCount] = useState(4)
  const piles = elements.filter((e) => e.type === 'pile' && e.relations.hostId === footing.id)
  const poly = footingFootprint(footing)
  const f = getFootingProps(footing)

  const fitBlock = () => {
    const offsets = piles.map((p) => pileOffset(p, footing))
    const d = Math.max(...piles.map((p) => getPileProps(p).diameter))
    updateElementProps(footing.id, fitBlockToPiles(offsets, d, f.shape, f.rotation))
  }

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3">
      <p className="mb-1 text-xs font-semibold text-[var(--color-text)]">Estacas hélice contínua ({piles.length})</p>
      <p className="mb-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
        Cada estaca é um elemento próprio, orçado à parte (execução, concreto, bomba, armadura e
        espaçadores). Defina o diâmetro e o comprimento e clique dentro do bloco quantas vezes quiser.
      </p>

      <div className="mb-2 grid grid-cols-3 gap-2 text-[10px] text-[var(--color-text-muted)]">
        <label className="flex flex-col gap-1">
          Diâmetro
          <select
            className={smallInput}
            value={String(defaults.diameter)}
            onChange={(e) => setPileDefaults({ diameter: Number(e.target.value) })}
          >
            {PILE_DIAMETERS.map(({ d }) => (
              <option key={d} value={String(d)}>
                Ø {Math.round(d * 100)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Compr. (m)
          <NumberField value={defaults.length} min={3} max={30} step={0.5} className={smallInput} onCommit={(length) => setPileDefaults({ length })} />
        </label>
        <label className="flex flex-col gap-1">
          Gaiola (m)
          <NumberField value={defaults.rebarLength} min={1} max={30} step={0.5} className={smallInput} onCommit={(rebarLength) => setPileDefaults({ rebarLength })} />
        </label>
      </div>

      <button
        type="button"
        onClick={() => setActiveTool('pile.place')}
        className={`mb-2 w-full rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition ${
          activeToolId === 'pile.place'
            ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
            : 'bg-[var(--color-accent)] text-white hover:opacity-90'
        }`}
      >
        {activeToolId === 'pile.place' ? 'Clique dentro do bloco… (Esc termina)' : '+ Adicionar estacas clicando no bloco'}
      </button>

      {piles.length > 0 && (
        <ul className="mb-2 max-h-40 overflow-y-auto text-xs">
          {piles.map((p) => {
            const [ox, oz] = pileOffset(p, footing)
            const g = getPileProps(p)
            const ok = insideBy([ox, oz], poly, g.diameter / 2)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => selectOne(p.id)}
                  className="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left tabular-nums hover:bg-[var(--color-bg)]"
                  title="Selecionar esta estaca"
                >
                  <span className={ok ? '' : 'font-semibold text-amber-700'}>
                    {ok ? '' : '⚠ '}
                    {p.name} · Ø{Math.round(g.diameter * 100)} × {formatNumber(g.length)} m
                  </span>
                  <span className="text-[var(--color-text-muted)]">
                    {formatNumber(ox)}; {formatNumber(oz)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-[var(--color-text-muted)]">Padrão com</span>
        <NumberField
          value={count}
          min={1}
          max={MAX_PILES}
          step={1}
          ariaLabel="Quantidade de estacas no arranjo padrão"
          className="w-12 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-1.5 py-0.5 text-right text-xs tabular-nums outline-none focus:border-[var(--color-accent)]"
          onCommit={(n) => setCount(Math.round(n))}
        />
        <button
          type="button"
          onClick={() => {
            if (piles.length > 0 && !confirm(`Substituir as ${piles.length} estaca(s) deste bloco por ${count} no arranjo padrão?`)) return
            layoutPiles(footing, count)
          }}
          className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1 hover:bg-[var(--color-bg)]"
          title="Cria estacas a 3 diâmetros de espaçamento, centralizadas no bloco"
        >
          Distribuir
        </button>
        {piles.length > 0 && (
          <button
            type="button"
            onClick={fitBlock}
            className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1 hover:bg-[var(--color-bg)]"
            title="Redimensiona o bloco para cobrir as estacas com 15cm além do raio"
          >
            Ajustar bloco às estacas
          </button>
        )}
      </div>
    </div>
  )
}

/** A selected pile: fine position inside its block and repetition into copies. */
function PileEditor({ pile, elements }: { pile: ElementRecord; elements: ElementRecord[] }) {
  const updateElementProps = useEditorStore((s) => s.updateElementProps)
  const selectOne = useEditorStore((s) => s.selectOne)
  const host = pileHost(pile, elements)
  const [ox, oz] = pileOffset(pile, host)
  const [copies, setCopies] = useState(1)
  const [step, setStep] = useState<Vec2>([1.2, 0])
  const center = host ? getFootingProps(host).position : ([0, 0] as Vec2)

  const move = (axis: 0 | 1, v: number) => {
    const off: Vec2 = [ox, oz]
    off[axis] = v
    updateElementProps(pile.id, { position: [center[0] + off[0], center[1] + off[1]] })
  }

  return (
    <>
      <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3">
        <p className="mb-1 text-xs font-semibold text-[var(--color-text)]">Posição no bloco</p>
        <p className="mb-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
          {host ? (
            <>
              Distância ao centro de{' '}
              <button type="button" className="underline" onClick={() => selectOne(host.id)}>
                {host.name}
              </button>
              . Setas ↑↓ ajustam de 5 em 5 cm.
            </>
          ) : (
            'Esta estaca não pertence a nenhum bloco.'
          )}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Label>
            X (m)
            <NumberField value={ox} step={0.05} min={-20} max={20} className={smallInput} onCommit={(v) => move(0, v)} />
          </Label>
          <Label>
            Y (m)
            <NumberField value={oz} step={0.05} min={-20} max={20} className={smallInput} onCommit={(v) => move(1, v)} />
          </Label>
        </div>
      </div>

      <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3">
        <p className="mb-1 text-xs font-semibold text-[var(--color-text)]">Repetir esta estaca</p>
        <p className="mb-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
          Cria cópias iguais (mesmo diâmetro e comprimento), cada uma deslocada do passo em relação à anterior.
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Label>
            Cópias
            <NumberField value={copies} min={1} max={MAX_PILES} step={1} className={smallInput} onCommit={(n) => setCopies(Math.round(n))} />
          </Label>
          <Label>
            Passo X (m)
            <NumberField value={step[0]} step={0.05} min={-20} max={20} className={smallInput} onCommit={(v) => setStep([v, step[1]])} />
          </Label>
          <Label>
            Passo Y (m)
            <NumberField value={step[1]} step={0.05} min={-20} max={20} className={smallInput} onCommit={(v) => setStep([step[0], v])} />
          </Label>
        </div>
        <button
          type="button"
          onClick={() => repeatPile(pile, copies, step)}
          className="mt-2 w-full rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
        >
          Criar {copies} cópia{copies > 1 ? 's' : ''}
        </button>
      </div>
    </>
  )
}

function ColumnFinishes({ column, elements }: { column: ElementRecord; elements: ElementRecord[] }) {
  const m = columnMeasures(column, elements)
  return (
    <FinishesEditor
      element={column}
      all={m.finishes}
      faces={m.circular ? [] : COLUMN_FACES.map((f) => ({ id: f.id, label: f.id, area: m.faces.find((x) => x.id === f.id)?.area ?? 0 }))}
      coatColor={m.finishColor}
      totalArea={m.finishArea}
      note="No 3D cada camada é uma casca na face, na sua cor. Massa + pintura inclui o lixamento; sem reboco, a pintura é acrílica direto no concreto, com selador."
      faceHint="Faces numeradas como na planta: 1 em cima, 2 à direita, 3 embaixo, 4 à esquerda (aparecem no desenho com o pilar selecionado)."
    />
  )
}

function BeamFinishes({ beam }: { beam: ElementRecord }) {
  const m = beamMeasures(beam)
  return (
    <FinishesEditor
      element={beam}
      all={m.finishes}
      faces={BEAM_FACES.map((f) => ({ id: f.id, label: f.label, area: m.faces.find((x) => x.id === f.id)?.area ?? 0 }))}
      coatColor={m.finishColor}
      totalArea={m.finishArea}
      note="Nas duas laterais e no fundo (o topo fica sob a laje e as pontas entram nos pilares). Sem reboco, a pintura é acrílica direto no concreto, com selador."
      faceHint="As laterais A e B e o fundo aparecem marcados no desenho com a viga selecionada."
    />
  )
}

function WallFinishes({ wall, elements }: { wall: ElementRecord; elements: ElementRecord[] }) {
  const all = wallFinishes(wall)
  const area = wallNetArea(wall, elements)
  const total = WALL_FACES.reduce((sum, f) => sum + (faceLayers(wall, f.id, all).length ? area : 0), 0)
  return (
    <FinishesEditor
      element={wall}
      all={all}
      faces={WALL_FACES.map((f) => ({ id: f.id, label: f.id.toUpperCase(), area }))}
      coatColor={String(wall.props.finishColor ?? DEFAULT_FINISH_COLOR)}
      totalArea={total}
      note="Cada face da parede pode ter o seu revestimento (ex.: porcelanato só do lado do banheiro). As camadas aparecem no 3D, com a espessura real."
      faceHint="As faces A e B aparecem marcadas no desenho com a parede selecionada."
    />
  )
}

/**
 * Revestimento of a column or wall, face by face: the "Todas" tab sets every face at once;
 * a face tab gives that face its own layers.
 */
function FinishesEditor({
  element,
  all,
  faces,
  coatColor,
  totalArea,
  note,
  faceHint,
}: {
  element: ElementRecord
  all: ColumnFinish[]
  faces: { id: string; label: string; area: number }[]
  coatColor: string
  totalArea: number
  note: string
  faceHint: string
}) {
  const updateElementProps = useEditorStore((s) => s.updateElementProps)
  const [tab, setTab] = useState<string>('all')
  const own = (element.props.faceFinishes as Record<string, unknown> | undefined) ?? {}
  const custom = faces.filter((f) => own[f.id] !== undefined).map((f) => f.id)
  const current = tab === 'all' || !faces.some((f) => f.id === tab) ? 'all' : tab
  const layers = current === 'all' ? all : faceLayers(element, current, all)
  const order = (next: ColumnFinish[]) => COLUMN_FINISHES.map((f) => f.id).filter((id) => next.includes(id))

  const set = (next: ColumnFinish[]) => {
    if (current === 'all') {
      // "Todas": every face gets these layers (faces with their own choice follow too).
      updateElementProps(element.id, { finishes: order(next), faceFinishes: undefined })
    } else {
      updateElementProps(element.id, { faceFinishes: { ...own, [current]: order(next) } })
    }
  }
  const toggle = (id: ColumnFinish) => set(layers.includes(id) ? layers.filter((l) => l !== id) : [...layers, id])
  const same = (a: ColumnFinish[]) => a.length === layers.length && a.every((l) => layers.includes(l))
  const resetFace = () => {
    const rest = { ...own }
    delete rest[current]
    updateElementProps(element.id, { faceFinishes: Object.keys(rest).length ? rest : undefined })
  }
  const faceArea = faces.find((f) => f.id === current)?.area

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3">
      <p className="mb-1 text-xs font-semibold text-[var(--color-text)]">Revestimento</p>
      <p className="mb-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
        Área revestida: {formatArea(totalArea)}. {note}
      </p>
      {faces.length > 0 && (
        <>
          <div className="mb-1 flex gap-1">
            {[{ id: 'all', label: 'Todas' }, ...faces].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTab(f.id)}
                title={f.id === 'all' ? 'Mesmo revestimento em todas as faces' : `Revestimento só da face ${f.label}`}
                className={`relative min-w-8 flex-1 rounded-[var(--radius-sm)] border px-2 py-1 text-[11px] font-semibold ${
                  current === f.id
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                    : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                }`}
              >
                {f.label}
                {custom.includes(f.id) && (
                  <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]" title="Esta face tem revestimento próprio" />
                )}
              </button>
            ))}
          </div>
          <p className="mb-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
            {current === 'all'
              ? custom.length
                ? `Mudar aqui vale para todas as faces (inclusive ${custom.join(', ')}, que hoje têm revestimento próprio).`
                : faceHint
              : `Face ${faces.find((f) => f.id === current)?.label}: ${formatArea(faceArea ?? 0)}.`}
            {current !== 'all' && custom.includes(current) && (
              <>
                {' '}
                <button type="button" onClick={resetFace} className="text-[var(--color-accent)] underline">
                  Voltar a seguir “Todas”
                </button>
              </>
            )}
          </p>
        </>
      )}
      <div className="mb-2 flex flex-wrap gap-1">
        {FINISH_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => set(p.layers)}
            className={`rounded-full border px-2 py-0.5 text-[11px] ${
              same(p.layers)
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        {COLUMN_FINISHES.map((f) => (
          <label key={f.id} className="flex items-center gap-2 text-xs text-[var(--color-text)]">
            <input type="checkbox" checked={layers.includes(f.id)} onChange={() => toggle(f.id)} />
            <span
              className="inline-block h-3 w-3 rounded-sm border border-black/20"
              style={{ background: finishColor(f, coatColor) }}
              title="Cor desta camada no 3D"
            />
            {f.label}
          </label>
        ))}
      </div>
    </div>
  )
}

function FootingColumnLink({ footing, elements }: { footing: ElementRecord; elements: ElementRecord[] }) {
  const candidates = columnCandidates(footing, elements)
  const current = String(footing.props.columnId ?? '')
  const linked = candidates.find((c) => c.column.id === current)
  // Columns already holding another footing can't take a second one.
  const taken = new Set(
    elements.filter((e) => e.type === 'footing' && e.id !== footing.id && e.props.columnId).map((e) => e.props.columnId as string),
  )

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3">
      <Label>Pilar conectado</Label>
      <select
        className={inputClass}
        value={linked ? current : ''}
        onChange={(e) => connectFooting(footing, e.target.value || null)}
      >
        <option value="">Nenhum</option>
        {candidates.map(({ column, distance }) => (
          <option key={column.id} value={column.id} disabled={taken.has(column.id)}>
            {column.name} — a {formatNumber(distance)} m{taken.has(column.id) ? ' (já tem sapata)' : ''}
          </option>
        ))}
      </select>
      <p className="mt-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
        {linked
          ? `A sapata fica centrada sob o ${linked.column.name}, que desce até ela (arranque). Com cálice “pelo pilar”, a abertura acompanha a seção dele.`
          : candidates.length === 0
            ? 'Não há pilares neste pavimento ainda. Ao colocar um pilar sobre a sapata, eles se conectam sozinhos.'
            : 'Escolha o pilar que esta sapata sustenta: ela é centralizada sob ele e o pilar ganha o arranque até a sapata.'}
      </p>
    </div>
  )
}

/** Door/window position as clear distances to the wall's two corners. */
function OpeningPosition({ element, elements }: { element: ElementRecord; elements: ElementRecord[] }) {
  const wall = elements.find((e) => e.id === element.relations.hostId)
  if (!wall || wall.type !== 'wall') return null
  const range = openingRange(wall, elements)
  const op = getOpeningProps(element)
  const [gapStart, gapEnd] = openingGaps(op.offset * range.length, op.width, range)
  const round = (n: number) => Math.round(Math.max(0, n) * 1000) / 1000

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] px-3 py-3">
      <p className="mb-1 text-xs font-semibold text-[var(--color-text)]">Posição na parede</p>
      <p className="mb-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
        Distância livre até cada canto. Você também pode arrastar a abertura na parede com a
        ferramenta Selecionar.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>Até o canto inicial (m)</Label>
          <NumberField
            value={round(gapStart)}
            min={0}
            step={0.05}
            onCommit={(gap) => setOpeningGap(element, 'start', gap)}
          />
        </div>
        <div>
          <Label>Até o canto final (m)</Label>
          <NumberField
            value={round(gapEnd)}
            min={0}
            step={0.05}
            onCommit={(gap) => setOpeningGap(element, 'end', gap)}
          />
        </div>
      </div>
      <p className="mt-2 text-[11px] text-[var(--color-text-muted)]">
        Parede: {wall.name} · vão livre {formatLength(range.endFace - range.startFace)}
      </p>
    </div>
  )
}

function CostBadge({ value, onClick }: { value: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Ver composições e insumos"
      className="flex items-center justify-between rounded-[var(--radius-md)] bg-[var(--color-accent-soft)] px-3 py-2 text-left transition hover:brightness-95"
    >
      <span className="text-xs font-medium text-[var(--color-accent)]">Custo direto · ver composição ›</span>
      <span className="text-sm font-semibold tabular-nums text-[var(--color-accent)]">
        {formatCurrency(value)}
      </span>
    </button>
  )
}

function QuickStart() {
  const pkg = useEditorStore((s) => s.activePackage)
  return (
    <div className="rounded-[var(--radius-md)] bg-[var(--color-bg)] px-3 py-2.5 text-xs">
      <p className="mb-1 font-semibold text-[var(--color-text)]">Comece rápido</p>
      {pkg === 'terreno' ? (
        <p>
          <b>Terreno (1)</b>: dois cliques nos cantos do lote (limpeza, placa e ligações
          provisórias entram sozinhos; no painel, limpeza mecânica e raspagem). <b>Árvores</b>: um
          clique em cada uma, para retirar ou manter. <b>Tapume</b>: desenhe trecho a trecho, como o
          arruamento, ou um clique dentro do terreno para cercá-lo todo. Depois, um clique coloca o <b>Refeitório</b>, os{' '}
          <b>Banheiros</b>, o <b>Escritório</b>, o <b>Almoxarifado</b> ou um <b>Container</b> — no
          painel escolha barracão de madeira ou container. <b>Arruamento</b> se desenha como parede;{' '}
          <b>Locação</b> é o gabarito em volta da obra. <b>Portão</b> e <b>Porta</b>: clique em cima do tapume. <b>Baias</b> de brita e areias, <b>centrais</b> de concreto, formas e armação : um clique onde ficam. <b>Estacionamento</b>: dois cliques nos cantos; dentro dele, <b>vagas</b> de carro, moto e bicicleta (clicando ao lado de uma, a próxima encosta nela).
        </p>
      ) : pkg === 'terraplenagem' ? (
        <p>
          <b>Escavação (1)</b>: desenhe a área a escavar (Tab digita as medidas) e escolha no painel a
          profundidade, o talude, o bota-fora e a compactação do fundo.
        </p>
      ) : pkg === 'completo' ? (
        <p>
          <b>Completo</b>: todos os pacotes juntos, tudo sólido. Os botões <b>Pacotes</b> no alto
          desligam o que você não quer ver (some da vista). Dá para selecionar, medir, alinhar,
          copiar, mover e apagar qualquer objeto; para desenhar, use a aba da disciplina.
        </p>
      ) : pkg === 'instalacoes' ? (
        <p>
          Cada botão é um sistema: <b>Elétrica</b>, <b>Hidráulica</b>, <b>Sanitário</b>,{' '}
          <b>Pluvial</b>, <b>Climatização</b>, <b>CFTV</b>, <b>Incêndio</b>, <b>Som</b>,{' '}
          <b>Dados</b>, <b>SPDA</b>, <b>Gás</b> e <b>Segurança</b>. No menu de cada um: os{' '}
          <b>trechos</b> (eletroduto, tubo, cabo), desenhados como parede, e os <b>pontos</b>{' '}
          (tomada, registro, câmera, extintor…), com um clique. A altura do piso fica no painel;
          um trecho com altura diferente no fim vira prumada.
        </p>
      ) : pkg === 'estrutural' ? (
        <p>
          <b>Pilar (3)</b> encaixa nos cantos das paredes; <b>Viga (4)</b> liga os pilares em
          sequência; <b>Laje (5)</b> se desenha pelos cantos; <b>Sapata (1)</b> vai sob os
          pilares. A arquitetura aparece translúcida como referência.
        </p>
      ) : (
        <p>
          Comece pela <b>Parede (1)</b>: clique canto a canto e feche no ponto inicial. No
          menu dela, <b>Montar nova parede</b> define o bloco e os acabamentos de cada lado. Depois
          desenhe o <b>Piso (2)</b>, que também se monta por camadas, e insira portas e janelas clicando nas paredes. O orçamento
          atualiza sozinho.
        </p>
      )}
    </div>
  )
}

function computeLiveStats(element: ElementRecord, elements: ElementRecord[]) {
  if (element.type === 'floor') {
    const f = getFloorProps(element)
    return [
      { label: 'Área', value: formatArea(polygonArea(f.vertices)) },
      { label: 'Perímetro', value: formatLength(polygonPerimeter(f.vertices)) },
      {
        label: 'Volume',
        value: `${formatNumber(polygonArea(f.vertices) * f.thickness)} m³`,
      },
    ]
  }
  if (element.type === 'wall') {
    const w = getWallProps(element)
    const len = wallLength(w.start, w.end)
    const openings = elements.filter((e) => e.relations.hostId === element.id)
    const openingArea = openings.reduce(
      (a, o) => a + getOpeningProps(o).width * getOpeningProps(o).height,
      0,
    )
    const net = Math.max(0, len * w.height - openingArea)
    return [
      { label: 'Comprimento', value: formatLength(len) },
      { label: 'Área bruta', value: formatArea(len * w.height) },
      { label: `Vãos (${openings.length})`, value: `− ${formatArea(openingArea)}` },
      { label: 'Área líquida', value: formatArea(net) },
      { label: 'Volume', value: `${formatNumber(net * w.thickness)} m³` },
    ]
  }
  if (element.type === 'ceiling') {
    const c = getCeilingProps(element)
    return [{ label: 'Área', value: formatArea(polygonArea(c.vertices)) }]
  }
  if (element.type === 'door' || element.type === 'window') {
    const o = getOpeningProps(element)
    return [
      { label: 'Largura', value: formatLength(o.width) },
      { label: 'Altura', value: formatLength(o.height) },
      { label: 'Área', value: formatArea(o.width * o.height) },
    ]
  }
  if (element.type === 'footing') {
    const m = footingMeasures(element, elements)
    const c = m.calice
    return [
      { label: 'B × L × h', value: `${formatNumber(m.width)} × ${formatNumber(m.length)} × ${formatNumber(m.height)} m` },
      { label: 'Concreto', value: `${formatNumber(m.concrete + (c?.concrete ?? 0), 3)} m³` },
      { label: 'Forma', value: formatArea(m.form + (c?.form ?? 0)) },
      { label: 'Aço CA-50', value: `${formatNumber(m.steel + (c?.steel ?? 0), 1)} kg` },
      { label: 'Escavação', value: `${formatNumber(m.excavation)} m³` },
      ...(c
        ? [
            { label: 'Cálice: abertura', value: `${formatNumber(c.innerB)} × ${formatNumber(c.innerL)} m` },
            { label: 'Cálice: externo', value: `${formatNumber(c.outerB)} × ${formatNumber(c.outerL)} × ${formatNumber(c.height)} m` },
          ]
        : []),
    ]
  }
  if (element.type === 'column') {
    const m = columnMeasures(element, elements)
    return [
      {
        label: 'Seção',
        value: m.circular ? `Ø ${formatNumber(m.diameter)} m` : `${formatNumber(m.width)} × ${formatNumber(m.depth)} m`,
      },
      { label: 'Altura', value: formatLength(m.height) },
      ...(m.inclination > 0.05
        ? [
            { label: 'Inclinação', value: `${formatNumber(m.inclination, 1)}°` },
            { label: 'Comprimento inclinado', value: formatLength(m.length) },
          ]
        : []),
      ...(m.arranque > 0
        ? [
            { label: `Arranque até ${m.footing?.name ?? 'a sapata'}`, value: formatLength(m.arranque) },
            { label: 'Comprimento total', value: formatLength(m.totalHeight) },
          ]
        : []),
      { label: 'Concreto', value: `${formatNumber(m.concrete, 3)} m³` },
      { label: 'Forma', value: formatArea(m.form) },
      { label: 'Aço CA-50', value: `${formatNumber(m.steel, 1)} kg` },
      ...(m.finishes.length ? [{ label: 'Revestimento', value: formatArea(m.finishArea) }] : []),
    ]
  }
  if (element.type === 'beam') {
    const m = beamMeasures(element)
    return [
      { label: 'Vão', value: formatLength(m.length) },
      { label: 'Seção', value: `${formatNumber(m.width)} × ${formatNumber(m.height)} m` },
      { label: 'Concreto', value: `${formatNumber(m.concrete, 3)} m³` },
      { label: 'Forma', value: formatArea(m.form) },
      { label: 'Aço CA-50', value: `${formatNumber(m.steel, 1)} kg` },
      ...(m.finishArea > 0 ? [{ label: 'Revestimento', value: formatArea(m.finishArea) }] : []),
    ]
  }
  if (element.type === 'facility') {
    const m = getFacilityProps(element)
    return [
      { label: 'Dimensões', value: `${formatNumber(m.width)} × ${formatNumber(m.depth)} m` },
      { label: 'Área', value: formatArea(m.area) },
      ...(m.container ? [{ label: 'Aluguel', value: `${m.months} meses` }] : []),
    ]
  }
  if (element.type === 'road') {
    const r = getRoadProps(element)
    return [
      { label: 'Comprimento', value: formatLength(r.length) },
      { label: 'Área', value: formatArea(r.area) },
    ]
  }
  if (element.type === 'locacao') {
    const l = getLocacaoProps(element)
    return [
      { label: 'Área do gabarito', value: formatArea(l.area) },
      { label: 'Perímetro', value: formatLength(l.perimeter) },
    ]
  }
  if (element.type === 'excavation') {
    const m = excavationMeasures(element, useEditorStore.getState().levels)
    return [
      { label: 'Área do fundo', value: formatArea(m.bottomArea) },
      ...(m.slope > 0 ? [{ label: 'Área no topo (com talude)', value: formatArea(m.topArea) }] : []),
      { label: 'Profundidade', value: formatLength(m.depth) },
      ...(() => {
        const lv = excavationLevels(element)
        const c = (n: number) => `${n >= 0 ? '+' : ''}${formatNumber(n, 2)} m`
        return [{ label: 'Cota do topo → fundo', value: `${c(lv.top)} → ${c(lv.bottom)}` }]
      })(),
      { label: 'Volume escavado', value: `${formatNumber(m.volume, 2)} m³` },
      ...(m.destination === 'bota_fora'
        ? [{ label: `Bota-fora (+${formatNumber(m.swell, 0)}% empolamento)`, value: `${formatNumber(m.looseVolume, 2)} m³` }]
        : []),
    ]
  }
  if (element.type === 'site') {
    const m = siteMeasures(element)
    return [
      { label: 'Área do terreno', value: formatArea(m.area) },
      { label: 'Perímetro (divisas)', value: formatLength(m.perimeter) },
      ...(m.trees.total > 0
        ? [{ label: 'Árvores no terreno', value: `${m.trees.remove} a retirar, ${m.trees.keep} a manter` }]
        : []),
    ]
  }
  if (element.type === 'tapume') {
    const m = tapumeMeasures(element)
    return [
      { label: 'Comprimento', value: formatLength(m.length) },
      ...(m.openings > 0 ? [{ label: `Vãos (${m.openings} portão/porta)`, value: `− ${formatLength(m.openingsLength)}` }] : []),
      { label: 'Área de tapume', value: `${formatArea(m.area)} (${formatLength(m.net)} × ${formatNumber(m.height)} m)` },
    ]
  }
  if (element.type === 'pile') {
    const m = pileMeasures(element)
    return [
      { label: 'Diâmetro × comprimento', value: `Ø${Math.round(m.diameter * 100)} cm × ${formatNumber(m.length)} m` },
      { label: 'Concreto (+10%)', value: `${formatNumber(m.concrete, 3)} m³` },
      { label: 'Armadura (gaiola)', value: `${formatNumber(m.steel, 1)} kg em ${formatNumber(m.rebar)} m` },
      { label: 'Espaçadores', value: `${m.spacers} un` },
    ]
  }
  if (element.type === 'slab') {
    const m = slabMeasures(element)
    return [
      { label: 'Área', value: formatArea(m.area) },
      { label: 'Perímetro', value: formatLength(m.perimeter) },
      ...(m.ribbed
        ? [{ label: 'Espessura média equivalente', value: `${formatNumber(m.concretePerM2 * 100, 1)} cm` }]
        : []),
      { label: m.precast ? 'Concreto (capa)' : 'Concreto', value: `${formatNumber(m.concrete, 3)} m³` },
      { label: 'Aço', value: `${formatNumber(m.steel, 1)} kg` },
    ]
  }
  return []
}

/** Cost tab: compositions of the selected element(s), each expandable into its insumos. */
function ElementCostPanel() {
  const selectedIds = useEditorStore((s) => s.selectedIds)
  const elements = useEditorStore((s) => s.elements)
  const lineItems = useEditorStore((s) => s.summary.lineItems)
  const catalog = useEditorStore((s) => pricingFor(s.budget))

  const selected = elements.filter((e) => selectedIds.includes(e.id))
  const lines = useMemo(
    () => lineItems.filter((l) => l.elementId && selectedIds.includes(l.elementId)),
    [lineItems, selectedIds],
  )
  const split = useMemo(() => costByType(lines, catalog), [lines, catalog])
  const total = lines.reduce((a, l) => a + l.subtotal, 0)

  if (selected.length === 0) {
    return (
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-[var(--color-text-muted)]">
        <p>Selecione um elemento para ver quanto ele custa e do que esse custo é feito.</p>
        <p className="text-xs">
          Cada serviço (composição) abre em insumos: materiais, mão de obra e equipamentos. O
          orçamento geral da obra fica no pacote <b>Orçamento</b>, no topo.
        </p>
      </div>
    )
  }

  const single = selected.length === 1 ? selected[0] : undefined
  const mod = single ? registry.get(single.type) : undefined

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="text-sm font-semibold">{single ? single.name : `${selected.length} elementos`}</p>
        {mod && <p className="text-xs text-[var(--color-text-muted)]">{mod.label}</p>}
      </div>

      <div className="rounded-[var(--radius-md)] bg-[var(--color-accent-soft)] px-3 py-2.5">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-medium text-[var(--color-accent)]">Custo direto</span>
          <span className="text-lg font-bold tabular-nums text-[var(--color-accent)]">
            {formatCurrency(total)}
          </span>
        </div>
        {lines.length > 0 && (
          <div className="mt-2">
            <TypeSplitBar split={split} />
          </div>
        )}
      </div>

      {lines.length === 0 ? (
        <p className="text-sm text-[var(--color-text-muted)]">Esse elemento ainda não gera custo.</p>
      ) : (
        <>
          <p className="text-xs text-[var(--color-text-muted)]">
            {lines.length} composição(ões) · clique para abrir os insumos
          </p>
          {lines.map((line, i) => (
            <div key={`${line.elementId}-${line.code}-${i}`}>
              {!single && (
                <p className="mb-1 text-[11px] text-[var(--color-text-muted)]">
                  {elements.find((e) => e.id === line.elementId)?.name} ·{' '}
                  {CATEGORY_LABELS[line.category] ?? line.category}
                </p>
              )}
              <CompositionRow item={line} catalog={catalog} compact />
            </div>
          ))}
        </>
      )}
    </div>
  )
}

/** The overall total stays one click away, but lives in its own workspace. */
function BudgetLink() {
  const total = useEditorStore((s) => s.summary.estimatedTotal)
  const setActivePackage = useEditorStore((s) => s.setActivePackage)
  return (
    <button
      type="button"
      onClick={() => setActivePackage('orcamento')}
      className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3 text-left transition hover:bg-[var(--color-accent-soft)]"
    >
      <span className="text-sm text-[var(--color-text-muted)]">Orçamento da obra ›</span>
      <span className="text-base font-bold tabular-nums text-[var(--color-accent)]">
        {formatCurrency(total)}
      </span>
    </button>
  )
}
