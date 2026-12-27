import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { useEditorStore } from '@/store/editorStore'
import { detectPdfScale, openPdf, readImage, renderPdfPage, scaleLabel, type RenderedPage } from '@/utils/pdf'
import { saveUnderlayImage, saveUnderlayVectors } from '@/services/underlayImages'
import { createId } from '@/utils/id'
import { startUnderlayTool } from '@/modules/underlay/tools'
import type { Vec2 } from '@/types'

const SCALES = [20, 25, 50, 75, 100, 125, 200, 250, 500]

type ScaleChoice = number | 'calibrar' | 'auto'

interface Pending {
  file: File
  pdf: PDFDocumentProxy | null
  pages: number
  /** Real meters per PDF point, written in the file by the CAD program (1:1 automatically) */
  detected: number | null
}

/** Center of what is already drawn on the level (where the base lands). */
function landingPoint(): Vec2 {
  const s = useEditorStore.getState()
  const pts: Vec2[] = []
  for (const el of s.elements) {
    if (el.placement.levelId !== s.activeLevelId) continue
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
 * "+ Importar PDF ou imagem" and its dialog. The base always ends up at real size (1:1):
 * from the scale the CAD program wrote into the PDF, or by clicking a known dimension.
 */
export function UnderlayImportButton() {
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [page, setPage] = useState(1)
  const [scale, setScale] = useState<ScaleChoice>('calibrar')
  const [busy, setBusy] = useState(false)
  const notify = useEditorStore((s) => s.notify)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      setBusy(true)
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const [pdf, detected] = await Promise.all([openPdf(file), detectPdfScale(file).catch(() => null)])
        setPending({ file, pdf, pages: pdf.numPages, detected })
        setScale(detected ? 'auto' : 'calibrar')
      } else if (file.type.startsWith('image/')) {
        setPending({ file, pdf: null, pages: 1, detected: null })
        setScale('calibrar')
      } else notify('Escolha um arquivo PDF ou uma imagem (PNG/JPG)')
      setPage(1)
    } catch {
      notify('Não foi possível abrir esse arquivo')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const confirm = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const s = useEditorStore.getState()
      const img: RenderedPage = pending.pdf ? await renderPdfPage(pending.pdf, page) : await readImage(pending.file)
      // Real width of the page. Until calibrated, an unknown PDF is assumed 1:50 and a picture 20 m wide.
      const realWidth =
        scale === 'auto' && pending.detected
          ? img.pointsWidth * pending.detected
          : typeof scale === 'number' && img.paperWidth > 0
            ? img.paperWidth * scale
            : img.paperWidth > 0
              ? img.paperWidth * 50
              : 20
      const key = createId('img')
      await saveUnderlayImage(key, img.blob)
      let vectorKey: string | undefined
      if (img.vectors) {
        vectorKey = createId('vec')
        await saveUnderlayVectors(vectorKey, img.vectors.positions, img.vectors.colors)
      }
      const baseName = pending.file.name.replace(/\.[^.]+$/, '')
      s.addUnderlay({
        id: createId('base'),
        name: pending.pages > 1 ? `${baseName} · pág. ${page}` : baseName,
        levelId: s.activeLevelId ?? s.levels[0].id,
        imageKey: key,
        vectorKey,
        pixelWidth: img.width,
        pixelHeight: img.height,
        metersPerPixel: realWidth / img.width,
        position: landingPoint(),
        rotation: 0,
        opacity: img.vectors ? 0.85 : 0.6,
        visible: true,
      })
      setPending(null)
      s.requestCamera('top')
      if (scale === 'calibrar') {
        startUnderlayTool('underlay.calibrate')
        s.notify('Agora clique nas duas pontas de uma medida conhecida (ex.: as faces de uma viga de 50 cm)')
      } else if (scale === 'auto') s.notify('Base importada em tamanho real (1:1), com a escala gravada no PDF')
      else s.notify(`Base importada (prancha 1:${scale}). Confira com a ferramenta Medir`)
    } catch {
      notify('Falha ao ler o PDF')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf,image/png,image/jpeg"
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
          {busy && !pending ? 'Abrindo…' : '+ Importar PDF ou imagem'}
        </button>
      </li>

      {pending &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
            onClick={() => !busy && setPending(null)}
          >
            <div
              className="w-[360px] rounded-[var(--radius-lg)] bg-white p-4 shadow-[var(--shadow-md)]"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="text-sm font-semibold">Importar base</p>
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

              <label className="mt-3 block text-xs font-medium text-[var(--color-text-muted)]">
                Tamanho real (1:1)
                <select
                  value={scale}
                  onChange={(e) => {
                    const v = e.target.value
                    setScale(v === 'calibrar' || v === 'auto' ? v : Number(v))
                  }}
                  className={field}
                >
                  {pending.detected && (
                    <option value="auto">Automático: escala gravada no PDF ({scaleLabel(pending.detected)})</option>
                  )}
                  <option value="calibrar">Clicar numa medida conhecida (ex.: viga de 50 cm)</option>
                  {pending.pdf &&
                    SCALES.map((sc) => (
                      <option key={sc} value={sc}>
                        Pela escala da prancha 1:{sc}
                      </option>
                    ))}
                </select>
              </label>
              <p className="mt-2 text-[11px] leading-snug text-[var(--color-text-muted)]">
                {scale === 'auto'
                  ? 'O PDF tem a escala gravada: ele entra em tamanho real, uma viga de 50 cm no PDF mede 50 cm aqui.'
                  : scale === 'calibrar'
                    ? 'Depois de importar, clique nas duas pontas de algo cuja medida você sabe (ex.: as faces de uma viga) e digite a medida: o desenho fica em tamanho real.'
                    : 'Use se você sabe em que escala a prancha foi impressa. Confira depois com a ferramenta Medir.'}{' '}
                A base entra no pavimento ativo, como fundo para desenhar por cima.
              </p>

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPending(null)}
                  className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void confirm()}
                  className="rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {busy ? 'Preparando…' : 'Importar'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
