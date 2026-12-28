import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useEditorStore } from '@/store/editorStore'
import { loadPdfPage, metersPerPoint, openPdf, renderPictures, scaleLabel, type DetectedScale, type OpenPdf, type PdfPage } from '@/utils/pdf'
import { saveUnderlayImage, saveUnderlayVectors } from '@/services/underlayImages'
import { createId } from '@/utils/id'
import { PdfPreview } from '@/components/layout/PdfPreview'
import { startUnderlayTool } from '@/modules/underlay/tools'
import type { Vec2 } from '@/types'

const SCALES = [20, 25, 50, 75, 100, 125, 200, 250, 500]

type ScaleChoice = number | 'calibrar' | 'auto' | 'outra'

interface Pending {
  file: File
  pdf: OpenPdf
  pages: number
}

/** Below this the page is a scan with at most a frame drawn over it. */
const FEW_LINES = 40

/** Where the scale came from, in the user's words. */
function explain(d: DetectedScale): string {
  const cotas = d.checked > 1 ? `${d.checked} cotas do desenho confirmam` : ''
  const base =
    d.source === 'arquivo'
      ? `Escala gravada no PDF pelo programa de desenho${cotas ? `; ${cotas}` : ''}.`
      : d.source === 'cotas'
        ? `Escala medida pelas cotas: ${cotas}.`
        : 'Escala escrita na prancha. O desenho não tem cotas para conferir: depois de importar, confira uma medida com a ferramenta Medir.'
  return d.source !== 'texto' && !d.sure ? `${base} O desenho tem partes em outras escalas: confira uma medida com a ferramenta Medir.` : base
}

/** Center of what is already drawn on the level (where the base lands). */
function landingPoint(levelId: string): Vec2 {
  const s = useEditorStore.getState()
  const pts: Vec2[] = []
  for (const el of s.elements) {
    if (el.placement.levelId !== levelId) continue
    const p = el.props
    if (Array.isArray(p.position)) pts.push(p.position as Vec2)
    if (Array.isArray(p.start)) pts.push(p.start as Vec2, p.end as Vec2)
    if (Array.isArray(p.vertices)) pts.push(...(p.vertices as Vec2[]))
  }
  if (!pts.length) return [0, 0]
  const xs = pts.map((p) => p[0])
  const zs = pts.map((p) => p[1])
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]
}

const field =
  'mt-1 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] px-2 py-1.5 text-sm'

/**
 * "+ Importar PDF" and its window: preview, color, level and scale. The PDF comes in as real
 * lines and at real size: the scale is read from the file or from the drawing's own
 * dimensions, never guessed.
 */
export function UnderlayImportButton() {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [page, setPage] = useState(1)
  const [scale, setScale] = useState<ScaleChoice>('calibrar')
  const [other, setOther] = useState('')
  const [busy, setBusy] = useState(false)
  /** The chosen page, already read (lines and scale) */
  const [read, setRead] = useState<PdfPage | null>(null)
  /** Its photo part, for the preview and then for the base */
  const [picture, setPicture] = useState<{ blob: Blob; bitmap: ImageBitmap } | null>(null)
  const [monochrome, setMonochrome] = useState(false)
  const [levelId, setLevelId] = useState('')
  const levels = useEditorStore((s) => s.levels)
  const notify = useEditorStore((s) => s.notify)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      setBusy(true)
      setRead(null)
      setPage(1)
      setPicture(null)
      setScale('calibrar')
      setMonochrome(false)
      const s = useEditorStore.getState()
      setLevelId(s.activeLevelId ?? s.levels[0].id)
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const pdf = await openPdf(file)
        setPending({ file, pdf, pages: pdf.doc.numPages })
      } else notify('Escolha um arquivo PDF')
    } catch (e) {
      notify((e as Error)?.name === 'PasswordException' ? 'Este PDF tem senha: salve uma cópia sem senha e importe' : 'Não foi possível abrir esse arquivo')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const close = () => {
    void pending?.pdf.doc.loadingTask.destroy()
    setPending(null)
    setRead(null)
    setPicture(null)
  }

  // Reads the page as soon as it is chosen, so the dialog can say its scale.
  const pdf = pending?.pdf
  useEffect(() => {
    if (!pdf) return
    let alive = true
    setRead(null)
    setPicture(null)
    loadPdfPage(pdf, page)
      .then(async (p) => {
        if (!alive) return
        setRead(p)
        setScale(p.scale ? 'auto' : 'calibrar')
        if (p.vectors && !p.hasImages) return
        const blob = await renderPictures(p)
        const bitmap = await createImageBitmap(blob)
        if (alive) setPicture({ blob, bitmap })
      })
      .catch(() => {
        if (alive) notify('Falha ao ler essa página do PDF')
      })
    return () => {
      alive = false
    }
  }, [pdf, page, notify])

  const typed = Number(other.replace(',', '.').replace(/^\s*1\s*[:/]\s*/, ''))
  const reading = !read
  const scan = !!read && read.hasImages && (read.vectors?.kinds.length ?? 0) < FEW_LINES
  const pictureMissing = !!read && (read.hasImages || !read.vectors) && !picture
  const ready = !busy && !reading && !pictureMissing && (scale !== 'outra' || typed > 0)

  const confirm = async () => {
    if (!pending || !read || !ready) return
    setBusy(true)
    try {
      const s = useEditorStore.getState()
      const baseName = pending.file.name.replace(/\.[^.]+$/, '')
      const common = {
        id: createId('base'),
        name: pending.pages > 1 ? `${baseName} · pág. ${page}` : baseName,
        levelId,
        position: landingPoint(levelId),
        monochrome,
        rotation: 0,
        visible: true,
      }
      let imageKey: string | undefined
      if (picture) {
        imageKey = createId('img')
        await saveUnderlayImage(imageKey, picture.blob)
      }
      let vectorKey: string | undefined
      if (read.vectors) {
        vectorKey = createId('vec')
        await saveUnderlayVectors(vectorKey, read.vectors)
      }
      // The plan shows only the active level: go to the one that received the base.
      if (s.activeLevelId !== levelId) s.setActiveLevelId(levelId)
      s.addUnderlay({
        ...common,
        imageKey,
        vectorKey,
        inPoints: true,
        pixelWidth: read.width,
        pixelHeight: read.height,
        // Until calibrated, 1:50 (the user is asked for a known dimension right after).
        metersPerPixel: scale === 'auto' && read.scale ? read.scale.metersPerPoint : metersPerPoint(scale === 'outra' ? typed : typeof scale === 'number' ? scale : 50),
        opacity: scan ? 0.6 : 0.85,
      })
      close()
      s.requestCamera('top')
      if (scale === 'calibrar') {
        startUnderlayTool('underlay.calibrate')
        s.notify('Agora clique nas duas pontas de uma medida conhecida (ex.: uma cota do desenho)')
      } else if (scale === 'auto' && read?.scale)
        s.notify(`Base importada em tamanho real (${scaleLabel(read.scale.metersPerPoint)}): 1 m no PDF é 1 m aqui`)
      else s.notify('Base importada. Confira uma medida com a ferramenta Medir')
    } catch {
      notify('Falha ao importar o arquivo')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <li>
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="w-full rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs font-medium text-[var(--color-accent)] hover:bg-[var(--color-bg)] disabled:opacity-50"
        >
          {busy && !pending ? 'Abrindo…' : '+ Importar PDF'}
        </button>
      </li>

      {pending &&
        createPortal(
          <div
            role="dialog"
            aria-label="Importar PDF"
            className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30"
            onClick={() => !busy && close()}
          >
            <div
              className="flex h-[min(720px,92vh)] w-[min(1120px,96vw)] flex-col overflow-hidden rounded-[var(--radius-lg)] bg-white shadow-[var(--shadow-md)] md:flex-row"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center bg-[var(--color-bg)] p-4">
                {read ? (
                  <PdfPreview page={read} picture={picture?.bitmap ?? null} monochrome={monochrome} />
                ) : (
                  <p className="text-xs text-[var(--color-text-muted)]">Abrindo a prévia…</p>
                )}
              </div>
              <div className="flex max-h-[55%] w-full shrink-0 flex-col overflow-y-auto p-4 md:max-h-none md:w-[320px]">
                <p className="text-sm font-semibold">Importar PDF</p>
                <p className="mt-0.5 truncate text-xs text-[var(--color-text-muted)]">{pending.file.name}</p>

                {pending.pages > 1 && (
                  <label className="mt-3 block text-xs font-medium text-[var(--color-text-muted)]">
                    Página ({pending.pages} no arquivo)
                    <select value={page} onChange={(e) => setPage(Number(e.target.value))} className={field}>
                      {Array.from({ length: pending.pages }, (_, i) => (
                        <option key={i} value={i + 1}>
                          Página {i + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="mt-3">
                  <p className="text-xs font-medium text-[var(--color-text-muted)]">Cor</p>
                  <div className="mt-1 grid grid-cols-2 gap-1 rounded-[var(--radius-sm)] bg-[var(--color-bg)] p-1">
                    {[false, true].map((mono) => (
                      <button
                        key={String(mono)}
                        type="button"
                        aria-pressed={monochrome === mono}
                        onClick={() => setMonochrome(mono)}
                        className={`rounded-[var(--radius-sm)] px-2 py-1.5 text-xs font-medium ${
                          monochrome === mono ? 'bg-white shadow-[var(--shadow-sm)]' : 'text-[var(--color-text-muted)]'
                        }`}
                      >
                        {mono ? 'Preto e branco' : 'Colorido'}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="mt-3 block text-xs font-medium text-[var(--color-text-muted)]">
                  Pavimento
                  <select value={levelId} onChange={(e) => setLevelId(e.target.value)} className={field}>
                    {levels.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </label>

                {reading ? (
                  <p className="mt-3 rounded-[var(--radius-sm)] bg-[var(--color-bg)] px-3 py-2 text-xs">Lendo as linhas e as medidas do PDF…</p>
                ) : (
                  <>
                    {scan && (
                      <p className="mt-3 rounded-[var(--radius-sm)] bg-amber-50 px-3 py-2 text-xs leading-snug text-amber-900">
                        Esta página é uma imagem dentro do PDF (escaneada ou exportada como figura): não tem linhas de verdade, então não dá para
                        encaixar nela. Se puder, peça o PDF exportado direto do Revit ou do AutoCAD.
                      </p>
                    )}
                    {read?.scale && scale === 'auto' && (
                      <div className="mt-3 rounded-[var(--radius-sm)] bg-[var(--color-accent-soft)] px-3 py-2 text-xs leading-snug">
                        <p>
                          Escala <b>{scaleLabel(read.scale.metersPerPoint)}</b>: 1 m no PDF vira 1 m aqui.
                        </p>
                        <p className="mt-0.5 text-[var(--color-text-muted)]">{explain(read.scale)}</p>
                        {read.scale.written && (
                          <p className="mt-1 text-amber-800">
                            A prancha diz 1:{read.scale.written}, mas foi impressa ajustada ao papel. Vale a medida verdadeira,{' '}
                            {scaleLabel(read.scale.metersPerPoint)}.
                          </p>
                        )}
                      </div>
                    )}
                    <label className="mt-3 block text-xs font-medium text-[var(--color-text-muted)]">
                      Escala do desenho
                      <select
                        value={scale}
                        onChange={(e) => {
                          const v = e.target.value
                          setScale(v === 'calibrar' || v === 'auto' || v === 'outra' ? v : Number(v))
                        }}
                        className={field}
                      >
                        {read?.scale && <option value="auto">Automática ({scaleLabel(read.scale.metersPerPoint)})</option>}
                        <option value="calibrar">Clicar numa medida conhecida</option>
                        {!!read?.scale?.others.length && (
                          <optgroup label="Outros desenhos desta página">
                            {read.scale.others.map((sc) => (
                              <option key={`o${sc}`} value={sc}>
                                1:{sc}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Escala da prancha">
                          {SCALES.filter((sc) => !read?.scale?.others.includes(sc)).map((sc) => (
                            <option key={sc} value={sc}>
                              1:{sc}
                            </option>
                          ))}
                          <option value="outra">Outra…</option>
                        </optgroup>
                      </select>
                    </label>
                    {scale === 'outra' && (
                      <label className="mt-2 block text-xs font-medium text-[var(--color-text-muted)]">
                        Escala 1:
                        <input autoFocus inputMode="decimal" value={other} onChange={(e) => setOther(e.target.value)} placeholder="ex.: 60" className={field} />
                      </label>
                    )}
                    {!!read?.scale?.others.length && scale === 'auto' && (
                      <p className="mt-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
                        Esta página tem desenhos em mais de uma escala. A automática é a do desenho principal; para usar outro, escolha a escala dele.
                      </p>
                    )}
                    {scale === 'calibrar' && (
                      <p className="mt-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
                        {!read?.scale && 'Não encontrei a escala neste arquivo. '}
                        Depois de importar, clique nas duas pontas de algo cuja medida você sabe (ex.: uma cota) e digite a medida.
                      </p>
                    )}
                    {typeof scale === 'number' && (
                      <p className="mt-2 text-[11px] leading-snug text-[var(--color-text-muted)]">Confira depois uma medida com a ferramenta Medir.</p>
                    )}
                  </>
                )}

                <div className="mt-auto flex justify-end gap-2 pt-4">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={close}
                    className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => void confirm()}
                    className="rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busy ? 'Preparando…' : reading || pictureMissing ? 'Lendo…' : 'Importar'}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
