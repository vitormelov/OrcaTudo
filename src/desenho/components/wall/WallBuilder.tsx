import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { DEFAULT_FINISH_COLOR, COLORED_FINISHES, normalizeFinishes } from '@/modules/finishes'
import { bandsForMaterial, TYPICAL_THICKNESS, WALL_MATERIALS, wallBands, wallModule } from '@/modules/wall'
import { setWallsProps, updateWallsOfType, useWallTypes, wallsOfType, wallTypeProps, type WallType } from '@/modules/wall/wallTypes'
import { layoutBands, removeBand, splitBand, TRIMS, type TrimKind, type WallBand } from '@/geometry/wallBands'
import { getWallProps } from '@/geometry/wall'
import { inputClass, NumberField } from '@/components/ui/fields'
import { pricingFor, useEditorStore } from '@/store/editorStore'
import { useCatalogoEmpresa } from '@/sync/catalogoEmpresaStore'
import type { ElementRecord } from '@/types'
import { createId } from '@/utils/id'
import { formatCurrency, formatNumber } from '@/utils/format'
import { useWallBuilder, type BuilderTarget } from '@/components/wall/wallBuilderStore'
import { WallPreview } from '@/components/wall/WallPreview'
import { finishChoices, metres, sameLayers, WALL_MODELS } from '@/components/wall/wallText'

type FaceId = 'a' | 'b'

export function WallBuilder() {
  const target = useWallBuilder((s) => s.target)
  if (!target) return null
  return createPortal(<Builder key={JSON.stringify(target)} target={target} />, document.body)
}

/** The wall the builder starts from. */
function startingWall(target: BuilderTarget): WallType {
  const { types } = useWallTypes.getState()
  if (target.kind === 'type') {
    const t = types.find((x) => x.id === target.id)
    if (t) return structuredClone(t)
  }
  if (target.kind === 'wall') {
    const el = useEditorStore.getState().elements.find((e) => e.id === target.id)
    if (el) {
      const w = getWallProps(el)
      return {
        id: createId(),
        name: '',
        material: w.material,
        thickness: w.thickness,
        height: w.height,
        bands: structuredClone({ a: wallBands(el, 'a'), b: wallBands(el, 'b') }),
      }
    }
  }
  return { id: createId(), ...structuredClone(WALL_MODELS[0].type), name: '' }
}

/** Services and cost of one metre of this wall, priced like the drawing. */
function useWallCost(wall: WallType) {
  const budget = useEditorStore((s) => s.budget)
  const catalogo = useCatalogoEmpresa((s) => s.idx)
  return useMemo(() => {
    const el: ElementRecord = {
      ...wallModule.create({ props: { ...wallTypeProps(wall), start: [0, 0], end: [1, 0] } }),
      id: 'montador',
      meta: { createdAt: 0, updatedAt: 0 },
    }
    const lines = wallModule.quantify(el, {
      elements: [el],
      catalog: pricingFor(budget).items,
      levels: [],
      getRelated: () => [],
      getByHost: () => [],
    })
    return { lines, total: lines.reduce((s, l) => s + l.subtotal, 0) }
    // `catalogo`: prices change when the company's catalog arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wall, budget, catalogo])
}

const chip = (on: boolean) =>
  `rounded-full border px-2.5 py-1 text-xs transition ${
    on
      ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] font-medium text-[var(--color-accent)]'
      : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
  }`
const heading = 'mb-2 text-sm font-semibold text-[var(--color-text)]'
const caption = 'mb-1 block text-xs text-[var(--color-text-muted)]'

function Builder({ target }: { target: BuilderTarget }) {
  const close = useWallBuilder((s) => s.close)
  const initial = useRef<WallType>(null!)
  initial.current ??= startingWall(target)
  const [wall, setWall] = useState<WallType>(initial.current)
  const [face, setFace] = useState<FaceId>('a')
  const [same, setSame] = useState(() => JSON.stringify(wall.bands.a) === JSON.stringify(wall.bands.b))
  const [spin, setSpin] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [peel, setPeel] = useState(true)
  const [discarding, setDiscarding] = useState(false)
  const [updateDrawn, setUpdateDrawn] = useState(true)
  const elements = useEditorStore((s) => s.elements)
  const typeCount = useWallTypes((s) => s.types.length)
  const drawn = target.kind === 'type' ? wallsOfType(elements, target.id).length : 0
  const cost = useWallCost(wall)

  const patch = (p: Partial<WallType>) => setWall((w) => ({ ...w, ...p }))
  const setBands = (next: (bands: WallBand[]) => WallBand[]) =>
    setWall((w) => {
      const bands = next(w.bands[face])
      return { ...w, bands: same ? { a: bands, b: structuredClone(bands) } : { ...w.bands, [face]: bands } }
    })

  const tryClose = () => {
    if (JSON.stringify(wall) === JSON.stringify(initial.current)) close()
    else setDiscarding(true)
  }
  const tryCloseRef = useRef(tryClose)
  tryCloseRef.current = tryClose
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // In a field, Esc only gives up that edit.
      const tag = (e.target as HTMLElement | null)?.tagName
      if (e.key === 'Escape' && tag !== 'INPUT' && tag !== 'SELECT') tryCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const highestJoint = Math.max(0, ...(['a', 'b'] as const).flatMap((f) => wall.bands[f].slice(0, -1).map((b) => b.top ?? 0)))

  const save = (thenDraw: boolean) => {
    const store = useEditorStore.getState()
    const name = wall.name.trim()
    if (target.kind === 'wall') {
      const type = { ...wall, name }
      const stored = name ? useWallTypes.getState().save(type) : true
      setWallsProps([target.id], () => ({ ...wallTypeProps(type), wallTypeId: name ? type.id : undefined, wallFlipped: false }))
      store.notify(!stored ? NOT_STORED : name ? `Parede aplicada e salva como “${name}”` : 'Parede aplicada')
      close()
      return
    }
    const type = { ...wall, name: name || `Parede ${typeCount + 1}` }
    const stored = useWallTypes.getState().save(type)
    const updated = updateDrawn && drawn ? updateWallsOfType(type, initial.current.height) : 0
    if (thenDraw) {
      useWallTypes.getState().setActive(type.id)
      if (store.activePackage !== 'arquitetura') store.setActivePackage('arquitetura')
      store.setActiveTool('wall.draw')
    }
    store.notify(
      !stored
        ? NOT_STORED
        : `“${type.name}” salva${updated ? ` · ${updated} ${updated === 1 ? 'parede atualizada' : 'paredes atualizadas'} no desenho` : ''}`,
    )
    close()
  }

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/45 p-4" onMouseDown={(e) => e.target === e.currentTarget && tryClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Montar parede"
        className="flex max-h-full w-full max-w-[1080px] flex-col overflow-hidden rounded-[var(--radius-lg)] bg-white text-[var(--color-text)] shadow-[var(--shadow-md)] md:h-[720px] md:flex-row"
      >
        <div className="relative h-64 shrink-0 bg-[radial-gradient(circle_at_50%_45%,#46505f,#14171c_75%)] md:h-auto md:w-[44%]">
          <WallPreview wall={wall} face={face} spin={spin} peel={peel} />
          <div className="absolute inset-x-3 bottom-3 flex items-center gap-2">
            {[
              { label: spin ? 'Parar' : 'Girar', on: spin, act: () => setSpin((v) => !v) },
              { label: 'Mostrar camadas', on: peel, act: () => setPeel((v) => !v) },
            ].map((b, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={b.on}
                onClick={b.act}
                className={`rounded-full px-3 py-1 text-xs font-medium ${b.on ? 'bg-white text-[#14171c]' : 'bg-white/15 text-white hover:bg-white/25'}`}
              >
                {b.label}
              </button>
            ))}
            <span className="ml-auto text-[11px] text-white/70">Arraste para girar</span>
          </div>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
            <div>
              {target.kind === 'new' && (
                <div className="mb-3 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-[var(--color-text-muted)]">Começar de:</span>
                  {WALL_MODELS.map((m) => (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => {
                        const t = structuredClone(m.type)
                        setWall((w) => ({ ...w, ...t }))
                        setSame(JSON.stringify(t.bands.a) === JSON.stringify(t.bands.b))
                        setFace('a')
                      }}
                      className={chip(false)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              )}
              <label className={caption} htmlFor="parede-nome">
                {target.kind === 'wall' ? 'Nome (preencha se quiser salvar para reutilizar)' : 'Nome da parede'}
              </label>
              <input
                id="parede-nome"
                className={inputClass}
                value={wall.name}
                maxLength={60}
                placeholder="Ex.: Banheiro meia parede"
                onChange={(e) => patch({ name: e.target.value })}
              />
            </div>

            <section>
              <h3 className={heading}>Do que ela é feita</h3>
              <div className="grid grid-cols-3 gap-2">
                <label className="min-w-0">
                  <span className={caption}>Material</span>
                  <select
                    className={inputClass}
                    value={wall.material}
                    onChange={(e) => {
                      const material = e.target.value
                      setWall((w) => ({
                        ...w,
                        material,
                        thickness: TYPICAL_THICKNESS[material] ?? w.thickness,
                        bands: bandsForMaterial(w.bands, material),
                      }))
                    }}
                  >
                    {WALL_MATERIALS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className={caption}>Espessura (m)</span>
                  <NumberField value={wall.thickness} min={0.05} max={0.4} step={0.005} onCommit={(thickness) => patch({ thickness })} />
                </label>
                <label>
                  <span className={caption}>Altura (m)</span>
                  <NumberField value={wall.height} min={Math.max(2, highestJoint + 0.05)} max={6} step={0.05} onCommit={(height) => patch({ height })} />
                </label>
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Acabamentos</h3>
                <label className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
                  <input
                    type="checkbox"
                    checked={same}
                    onChange={(e) => {
                      setSame(e.target.checked)
                      if (e.target.checked) setWall((w) => ({ ...w, bands: { a: w.bands[face], b: structuredClone(w.bands[face]) } }))
                    }}
                  />
                  Iguais nos dois lados
                </label>
              </div>
              {!same && (
                <div className="mb-2 flex gap-1" role="tablist" aria-label="Lado da parede">
                  {(['a', 'b'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      role="tab"
                      aria-selected={face === f}
                      onClick={() => setFace(f)}
                      className={`flex-1 rounded-[var(--radius-sm)] border px-2 py-1.5 text-xs font-semibold ${
                        face === f
                          ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                          : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                      }`}
                    >
                      Face {f.toUpperCase()}
                    </button>
                  ))}
                </div>
              )}
              <Bands key={face} bands={wall.bands[face]} height={wall.height} material={wall.material} onChange={setBands} />
            </section>

            <details className="text-xs">
              <summary className="cursor-pointer text-sm">
                <b className="font-semibold">Custo: {formatCurrency(cost.total)}</b>{' '}
                <span className="text-xs text-[var(--color-text-muted)]">por metro de parede, sem BDI e sem descontar vãos</span>
              </summary>
              <ul className="mt-2 space-y-1">
                {cost.lines.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="min-w-0 text-[var(--color-text-muted)]">{l.description}</span>
                    <span className="shrink-0 tabular-nums">
                      {formatNumber(l.quantity)} {l.unit} · {formatCurrency(l.subtotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </div>

          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] px-5 py-3">
            {discarding ? (
              <>
                <span className="mr-auto text-sm">Sair sem guardar o que você montou?</span>
                <Button onClick={() => setDiscarding(false)}>Continuar montando</Button>
                <Button onClick={close} danger>
                  Descartar
                </Button>
              </>
            ) : (
              <>
                {drawn > 0 && (
                  <label className="mr-auto flex items-center gap-1.5 text-xs">
                    <input type="checkbox" checked={updateDrawn} onChange={(e) => setUpdateDrawn(e.target.checked)} />
                    {drawn === 1 ? 'Atualizar a parede já desenhada com ela' : `Atualizar as ${drawn} paredes já desenhadas com ela`}
                  </label>
                )}
                <Button onClick={tryClose}>Cancelar</Button>
                {target.kind === 'wall' ? (
                  <Button primary onClick={() => save(false)}>
                    {wall.name.trim() ? 'Aplicar e salvar' : 'Aplicar nesta parede'}
                  </Button>
                ) : (
                  <>
                    <Button onClick={() => save(false)}>Salvar</Button>
                    <Button primary onClick={() => save(true)}>
                      Salvar e desenhar
                    </Button>
                  </>
                )}
              </>
            )}
          </footer>
        </div>
      </div>
    </div>
  )
}

const NOT_STORED = 'O navegador não deixou guardar esta parede: ela some quando você fechar a página'

function Button({ children, onClick, primary, danger }: { children: React.ReactNode; onClick: () => void; primary?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-[var(--radius-sm)] px-4 py-2 text-sm font-medium transition ${
        primary
          ? 'bg-[var(--color-accent)] text-white hover:opacity-90'
          : danger
            ? 'bg-[var(--color-danger)] text-white hover:opacity-90'
            : 'border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-bg)]'
      }`}
    >
      {children}
    </button>
  )
}

/** The bands of a face, listed as they are on the wall: the top one first. */
function Bands({
  bands,
  height,
  material,
  onChange,
}: {
  bands: WallBand[]
  height: number
  material: string
  onChange: (next: (bands: WallBand[]) => WallBand[]) => void
}) {
  const spans = layoutBands(bands, height).bands
  const set = (i: number, p: Partial<WallBand>) => onChange((all) => all.map((b, k) => (k === i ? { ...b, ...p } : b)))
  const choices = finishChoices(material)

  return (
    <div className="space-y-2">
      {bands
        .map((band, i) => {
          const span = spans.find((s) => s.index === i)
          const last = i === bands.length - 1
          const below = i > 0 ? (bands[i - 1].top ?? 0) : 0
          const above = i + 1 === bands.length - 1 ? height : (bands[i + 1]?.top ?? height)
          const colored = normalizeFinishes(band.layers).some((l) => COLORED_FINISHES.includes(l))
          return (
            <div key={i} className="space-y-2">
              {!last && (
                <div className="flex items-center gap-2 pl-3">
                  <span className="shrink-0 text-xs text-[var(--color-text-muted)]">Separação</span>
                  <select
                    aria-label="Acabamento que separa as duas faixas"
                    className={`${inputClass} !py-1.5 text-xs`}
                    value={band.trim?.kind ?? ''}
                    onChange={(e) => {
                      const kind = e.target.value as TrimKind | ''
                      set(i, { trim: kind ? { kind, color: TRIMS[kind].color } : null })
                    }}
                  >
                    <option value="">Nada, só o encontro</option>
                    {Object.entries(TRIMS).map(([kind, t]) => (
                      <option key={kind} value={kind}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  {band.trim && <ColorInput label="Cor da separação" value={band.trim.color} onChange={(color) => set(i, { trim: { ...band.trim!, color } })} />}
                </div>
              )}
              <div className="rounded-[var(--radius-md)] border border-[var(--color-border)] p-3">
                <div className="mb-2 flex items-center gap-2 text-xs">
                  {bands.length === 1 ? (
                    <b className="font-semibold">Parede toda</b>
                  ) : last ? (
                    <b className="font-semibold">De {metres(span?.y0 ?? below)} m até o topo</b>
                  ) : (
                    <>
                      <b className="shrink-0 font-semibold">De {metres(span?.y0 ?? below)} m até</b>
                      <NumberField
                        ariaLabel="Altura do topo da faixa, em metros"
                        value={band.top ?? height}
                        min={Math.round((below + 0.15) * 100) / 100}
                        max={Math.round((above - 0.15) * 100) / 100}
                        step={0.05}
                        className="w-16 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1 text-xs tabular-nums outline-none focus:border-[var(--color-accent)]"
                        onCommit={(top) => set(i, { top })}
                      />
                      <b className="font-semibold">m</b>
                    </>
                  )}
                  <span className="ml-auto flex items-center gap-3">
                    <button
                      type="button"
                      disabled={(span ? span.y1 - span.y0 : 0) < 0.5}
                      onClick={() => onChange((all) => splitBand(all, i, height))}
                      title="Divide esta faixa em duas alturas"
                      className="font-medium text-[var(--color-accent)] hover:underline disabled:opacity-40"
                    >
                      Dividir
                    </button>
                    {bands.length > 1 && (
                      <button type="button" onClick={() => onChange((all) => removeBand(all, i))} className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)]">
                        Tirar
                      </button>
                    )}
                    {colored && <ColorInput label="Cor do acabamento" value={band.color || DEFAULT_FINISH_COLOR} onChange={(color) => set(i, { color })} />}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {choices.map((c) => (
                    <button key={c.label} type="button" aria-pressed={sameLayers(c.layers, band.layers)} onClick={() => set(i, { layers: c.layers })} className={chip(sameLayers(c.layers, band.layers))}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )
        })
        .reverse()}
    </div>
  )
}

function ColorInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input
      type="color"
      aria-label={label}
      title={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-7 w-9 shrink-0 cursor-pointer rounded border border-[var(--color-border)] bg-white p-0.5"
    />
  )
}
